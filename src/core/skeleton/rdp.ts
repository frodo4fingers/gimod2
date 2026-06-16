import type { Point } from '../plc/interior-point'

// Perpendicular distance from p to the line through a and b.
function perpDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy)
  if (len === 0) return Math.hypot(p.x - a.x, p.y - a.y)
  return Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / len
}

// Ramer-Douglas-Peucker polyline simplification.
export function rdp(points: ReadonlyArray<Point>, eps: number): Point[] {
  if (points.length < 3) return [...points]
  const a = points[0]
  const b = points[points.length - 1]
  let maxD = -1
  let idx = -1
  for (let i = 1; i < points.length - 1; i++) {
    const d = perpDistance(points[i], a, b)
    if (d > maxD) {
      maxD = d
      idx = i
    }
  }
  if (maxD > eps) {
    const left = rdp(points.slice(0, idx + 1), eps)
    const right = rdp(points.slice(idx), eps)
    return [...left.slice(0, -1), ...right]
  }
  return [a, b]
}
