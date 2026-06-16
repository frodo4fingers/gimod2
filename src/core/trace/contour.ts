import type { Point } from '../plc/interior-point'
import type { ComponentMap } from './components'

// Trace the outer boundary of `label` by following pixel-edge cracks,
// keeping the interior on the right (clockwise loop in y-down coordinates).
export function traceContour(map: ComponentMap, label: number): Point[] {
  const { labels, width, height } = map
  const fg = (x: number, y: number): boolean =>
    x >= 0 && x < width && y >= 0 && y < height && labels[y * width + x] === label

  // Corner grid is (width+1) x (height+1); encode a corner as a single number.
  const cornerW = width + 1
  const key = (x: number, y: number): number => y * cornerW + x
  const next = new Map<number, number>()
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (labels[y * width + x] !== label) continue
      if (!fg(x, y - 1)) next.set(key(x, y), key(x + 1, y)) // top edge,    travel +x
      if (!fg(x + 1, y)) next.set(key(x + 1, y), key(x + 1, y + 1)) // right edge,  travel +y
      if (!fg(x, y + 1)) next.set(key(x + 1, y + 1), key(x, y + 1)) // bottom edge, travel -x
      if (!fg(x - 1, y)) next.set(key(x, y + 1), key(x, y)) // left edge,   travel -y
    }
  }

  // Start at the top-left corner of the topmost-leftmost pixel of this label.
  let start = -1
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] === label) {
      const x = i % width
      const y = (i - x) / width
      start = key(x, y)
      break
    }
  }
  if (start < 0) return []

  const ring: Point[] = []
  let cur = start
  for (let guard = 0; guard <= next.size; guard++) {
    ring.push({ x: cur % cornerW, y: (cur - (cur % cornerW)) / cornerW })
    const nx = next.get(cur)
    if (nx === undefined) break
    cur = nx
    if (cur === start) break
  }
  return ring
}

// Drop corners that lie on a straight run (zero cross product with neighbours).
export function simplifyCollinear(ring: ReadonlyArray<Point>): Point[] {
  const n = ring.length
  if (n < 3) return [...ring]
  const out: Point[] = []
  for (let i = 0; i < n; i++) {
    const a = ring[(i - 1 + n) % n]
    const b = ring[i]
    const c = ring[(i + 1) % n]
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
    if (cross !== 0) out.push(b)
  }
  return out
}
