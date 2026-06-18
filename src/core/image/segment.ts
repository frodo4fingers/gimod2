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
export function quantizeColors(
  src: RasterImage,
  minFraction = 0.005,
  mergeDist = 30,
): QuantizeResult {
  const { data, width, height } = src
  const n = width * height
  const count = new Map<number, number>()
  const sum = new Map<number, [number, number, number]>()
  for (let i = 0; i < n; i++) {
    const r = data[i * 4]
    const g = data[i * 4 + 1]
    const b = data[i * 4 + 2]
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
