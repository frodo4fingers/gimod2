import type { RasterImage } from './raster'
import type { BinaryImage } from './threshold'

export interface QuantizeResult {
  labels: Int32Array // dominant-palette index per pixel
  palette: Array<[number, number, number]> // RGB centroid of each layer color
  width: number
  height: number
}

// Quantize an image to its dominant colors and assign every pixel to the nearest
// one. Coarse 12-bit buckets (4 bits/channel) gather candidate colors; only buckets
// covering >= minFraction of the image survive, so thin antialiased boundary colors
// are discarded and their pixels snap onto the nearest real layer color.
//
// One perceptual band can straddle a 4-bit bucket edge and split into two or three
// near-identical centroids; left alone they fight pixel-by-pixel over the band and
// shatter it into salt-and-pepper labels. So after thresholding, candidate centroids
// are visited most-frequent first and any later centroid within mergeDist (Euclidean
// RGB) of a kept one is dropped — collapsing each band to a single color.
// `darkCutoff` (0 = off) excludes near-black pixels from the fill palette and labels
// them -1 (unassigned). Geological maps draw separator lines, faults, hatching, plus
// signs and text as black marks over solid colour fills; leaving them unassigned (to be
// reabsorbed by fillDarkPixels) means a mark inside one layer disappears, while a black
// line between two layers splits at its medial axis into a clean boundary.
export function quantizeColors(
  src: RasterImage,
  minFraction = 0.005,
  mergeDist = 30,
  darkCutoff = 0,
): QuantizeResult {
  const { data, width, height } = src
  const n = width * height
  const isDark = (r: number, g: number, b: number): boolean =>
    darkCutoff > 0 && Math.max(r, g, b) < darkCutoff
  const count = new Map<number, number>()
  const sum = new Map<number, [number, number, number]>()
  for (let i = 0; i < n; i++) {
    const r = data[i * 4]
    const g = data[i * 4 + 1]
    const b = data[i * 4 + 2]
    if (isDark(r, g, b)) continue // dark marks never seed a fill colour
    const key = (r >> 4) | ((g >> 4) << 4) | ((b >> 4) << 8)
    count.set(key, (count.get(key) ?? 0) + 1)
    const s = sum.get(key)
    if (s) {
      s[0] += r
      s[1] += g
      s[2] += b
    } else {
      sum.set(key, [r, g, b])
    }
  }

  const minCount = Math.max(1, Math.floor(n * minFraction))
  const centroid = (key: number, c: number): [number, number, number] => {
    const s = sum.get(key) as [number, number, number]
    return [Math.round(s[0] / c), Math.round(s[1] / c), Math.round(s[2] / c)]
  }
  // Candidate centroids, most-frequent first. Fall back to every bucket when the
  // threshold rejects all of them (e.g. a smooth gradient with no dominant color).
  let candidates = [...count].filter(([, c]) => c >= minCount)
  if (candidates.length === 0) candidates = [...count]
  candidates.sort((a, b) => b[1] - a[1])

  const mergeSq = mergeDist * mergeDist
  const palette: Array<[number, number, number]> = []
  for (const [key, c] of candidates) {
    const p = centroid(key, c)
    const dup = palette.some((q) => {
      const dr = p[0] - q[0]
      const dg = p[1] - q[1]
      const db = p[2] - q[2]
      return dr * dr + dg * dg + db * db < mergeSq
    })
    if (!dup) palette.push(p)
  }

  const labels = new Int32Array(n)
  for (let i = 0; i < n; i++) {
    const r = data[i * 4]
    const g = data[i * 4 + 1]
    const b = data[i * 4 + 2]
    if (isDark(r, g, b)) {
      labels[i] = -1 // unassigned; fillDarkPixels reabsorbs it into the nearest fill
      continue
    }
    let best = 0
    let bestD = Number.POSITIVE_INFINITY
    for (let k = 0; k < palette.length; k++) {
      const p = palette[k]
      const dr = r - p[0]
      const dg = g - p[1]
      const db = b - p[2]
      const d = dr * dr + dg * dg + db * db
      if (d < bestD) {
        bestD = d
        best = k
      }
    }
    labels[i] = best
  }
  return { labels, palette, width, height }
}

// Reabsorb dark marks. quantizeColors(darkCutoff > 0) leaves separator lines, faults,
// hatching, text and dots as -1. Multi-source BFS grows every assigned fill outward in
// lockstep, so each -1 pixel takes the label of its nearest fill and ties break at the
// medial axis between two fills. Effect: a black mark surrounded by one fill vanishes
// (same label both sides → no crack), while a black line between two fills splits down
// its centre into one clean boundary the tracer can pick up. No-op when nothing is -1.
export function fillDarkPixels(q: QuantizeResult): QuantizeResult {
  const { labels, palette, width, height } = q
  const n = width * height
  const out = Int32Array.from(labels)
  let head = 0
  const queue = new Int32Array(n)
  for (let i = 0; i < n; i++) {
    if (out[i] !== -1) queue[head++] = i
  }
  if (head === 0 || head === n) return { labels: out, palette, width, height }

  let tail = head
  for (let read = 0; read < tail; read++) {
    const i = queue[read]
    const l = out[i]
    const x = i % width
    const y = (i / width) | 0
    if (x > 0 && out[i - 1] === -1) {
      out[i - 1] = l
      queue[tail++] = i - 1
    }
    if (x < width - 1 && out[i + 1] === -1) {
      out[i + 1] = l
      queue[tail++] = i + 1
    }
    if (y > 0 && out[i - width] === -1) {
      out[i - width] = l
      queue[tail++] = i - width
    }
    if (y < height - 1 && out[i + width] === -1) {
      out[i + width] = l
      queue[tail++] = i + width
    }
  }
  return { labels: out, palette, width, height }
}

// Remove speckle from a label map: any 4-connected component smaller than minArea
// is dissolved into the neighbouring label that borders it most. Antialiased pixels
// along a boundary snap to whichever real layer is nearer, but the loser still leaves
// pin-sized blobs that would otherwise each become a spurious meshed region. Genuine
// thin layers run the width of the image, so they stay far above the threshold; real
// faults are boundaries between large blocks and are untouched. Iterated so chains of
// adjacent specks collapse. minArea defaults to 0.05% of the image (min 16 px).
export function denoiseLabels(q: QuantizeResult, minArea = 0): QuantizeResult {
  const { labels, palette, width, height } = q
  const n = width * height
  const out = Int32Array.from(labels)
  const threshold = minArea > 0 ? minArea : Math.max(16, Math.floor(n * 0.0005))
  const comp = new Int32Array(n)
  const stack: number[] = []

  for (let pass = 0; pass < 8; pass++) {
    comp.fill(-1)
    let merged = 0
    for (let seed = 0; seed < n; seed++) {
      if (comp[seed] !== -1) continue
      const l = out[seed]
      const cells: number[] = []
      stack.length = 0
      stack.push(seed)
      comp[seed] = seed
      while (stack.length > 0) {
        const i = stack.pop() as number
        cells.push(i)
        const x = i % width
        const y = (i / width) | 0
        if (x > 0 && comp[i - 1] === -1 && out[i - 1] === l) {
          comp[i - 1] = seed
          stack.push(i - 1)
        }
        if (x < width - 1 && comp[i + 1] === -1 && out[i + 1] === l) {
          comp[i + 1] = seed
          stack.push(i + 1)
        }
        if (y > 0 && comp[i - width] === -1 && out[i - width] === l) {
          comp[i - width] = seed
          stack.push(i - width)
        }
        if (y < height - 1 && comp[i + width] === -1 && out[i + width] === l) {
          comp[i + width] = seed
          stack.push(i + width)
        }
      }
      if (cells.length >= threshold) continue

      const tally = new Map<number, number>()
      for (const i of cells) {
        const x = i % width
        const y = (i / width) | 0
        if (x > 0 && out[i - 1] !== l) tally.set(out[i - 1], (tally.get(out[i - 1]) ?? 0) + 1)
        if (x < width - 1 && out[i + 1] !== l)
          tally.set(out[i + 1], (tally.get(out[i + 1]) ?? 0) + 1)
        if (y > 0 && out[i - width] !== l)
          tally.set(out[i - width], (tally.get(out[i - width]) ?? 0) + 1)
        if (y < height - 1 && out[i + width] !== l)
          tally.set(out[i + width], (tally.get(out[i + width]) ?? 0) + 1)
      }
      let bestLabel = l
      let bestCount = 0
      for (const [k, c] of tally) {
        if (c > bestCount) {
          bestCount = c
          bestLabel = k
        }
      }
      if (bestCount > 0 && bestLabel !== l) {
        for (const i of cells) out[i] = bestLabel
        merged++
      }
    }
    if (merged === 0) break
  }
  return { labels: out, palette, width, height }
}

// Dissolve enclosed islands: any 4-connected component whose entire boundary touches
// exactly one other label is a mark, not a layer — merge it into that single neighbour.
// This is the contextual discriminator the whole pipeline rests on: a real boundary has
// DIFFERENT fills on its two sides, so a real layer is flanked by >=2 neighbours (or the
// image border). A text glyph, the dark-red anti-alias halo a black letter leaves on a
// colour fill, or any speckle sealed inside one layer is flanked by exactly ONE — so it
// vanishes into its host. Genuine layers (multi-neighbour) and the connected salt plume
// (one big component spanning dome+stem) are untouched. The area cap separates a mark
// from a genuine pinched lens: denoiseLabels already clears speckle below 0.05%, and a
// real layer wedge sealed inside another by an intrusion still runs a few hundred px,
// while a glyph or its anti-alias halo stays tiny. maxArea defaults to 0.15% of the
// image — a band just above the denoise floor, so the dark-red "B" halo (~130 px) goes
// while the salt-pinched 'a' wedge (~680 px) survives.
export function dissolveEnclosedIslands(q: QuantizeResult, maxArea = 0): QuantizeResult {
  const { labels, palette, width, height } = q
  const n = width * height
  const out = Int32Array.from(labels)
  const cap = maxArea > 0 ? maxArea : Math.max(64, Math.floor(n * 0.0015))
  const comp = new Int32Array(n)
  const stack: number[] = []

  for (let pass = 0; pass < 8; pass++) {
    comp.fill(-1)
    let merged = 0
    for (let seed = 0; seed < n; seed++) {
      if (comp[seed] !== -1) continue
      const l = out[seed]
      const cells: number[] = []
      stack.length = 0
      stack.push(seed)
      comp[seed] = seed
      while (stack.length > 0) {
        const i = stack.pop() as number
        cells.push(i)
        const x = i % width
        const y = (i / width) | 0
        if (x > 0 && comp[i - 1] === -1 && out[i - 1] === l) {
          comp[i - 1] = seed
          stack.push(i - 1)
        }
        if (x < width - 1 && comp[i + 1] === -1 && out[i + 1] === l) {
          comp[i + 1] = seed
          stack.push(i + 1)
        }
        if (y > 0 && comp[i - width] === -1 && out[i - width] === l) {
          comp[i - width] = seed
          stack.push(i - width)
        }
        if (y < height - 1 && comp[i + width] === -1 && out[i + width] === l) {
          comp[i + width] = seed
          stack.push(i + width)
        }
      }
      if (cells.length > cap) continue

      // Distinct neighbouring labels. Touching the image border counts as a second
      // "neighbour" so a layer running off-canvas is never mistaken for an island.
      let neighbour = -2 // -2 = none seen yet, -1 = border, >=0 = a label
      let multiple = false
      for (const i of cells) {
        const x = i % width
        const y = (i / width) | 0
        const sides = [
          x > 0 ? out[i - 1] : -1,
          x < width - 1 ? out[i + 1] : -1,
          y > 0 ? out[i - width] : -1,
          y < height - 1 ? out[i + width] : -1,
        ]
        for (const s of sides) {
          if (s === l) continue
          if (neighbour === -2) neighbour = s
          else if (s !== neighbour) {
            multiple = true
            break
          }
        }
        if (multiple) break
      }
      // Enclosed by exactly one real label (not the border) -> dissolve into it.
      if (!multiple && neighbour >= 0) {
        for (const i of cells) out[i] = neighbour
        merged++
      }
    }
    if (merged === 0) break
  }
  return { labels: out, palette, width, height }
}

// Color seams: foreground where any 4-neighbor has a different palette label. The
// resulting curves are closed and continuous (region boundaries always close), which
// is exactly what the skeleton pipeline expects.
export function colorSeams(q: {
  labels: Int32Array
  width: number
  height: number
}): BinaryImage {
  const { labels, width, height } = q
  const data = new Uint8Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const l = labels[i]
      const diff =
        (x > 0 && labels[i - 1] !== l) ||
        (x < width - 1 && labels[i + 1] !== l) ||
        (y > 0 && labels[i - width] !== l) ||
        (y < height - 1 && labels[i + width] !== l)
      if (diff) data[i] = 1
    }
  }
  return { data, width, height }
}
