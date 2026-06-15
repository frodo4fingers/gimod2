export interface Point {
  x: number
  y: number
}

export function pointInPolygon(p: Point, ring: ReadonlyArray<Point>): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]
    const b = ring[j]
    const straddles = a.y > p.y !== b.y > p.y
    if (straddles && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside
    }
  }
  return inside
}

// Scanline at the ring's mid-y; return the midpoint of the widest interior span.
// Robust for concave shapes where the centroid lands outside (the old X-Wing bug).
export function interiorPoint(ring: ReadonlyArray<Point>): Point {
  let minY = Number.POSITIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  for (const p of ring) {
    if (p.y < minY) minY = p.y
    if (p.y > maxY) maxY = p.y
  }
  // Nudge off exact vertex rows to avoid grazing intersections.
  const y = minY + (maxY - minY) * 0.5009
  const xs: number[] = []
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]
    const b = ring[j]
    if (a.y > y !== b.y > y) {
      xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x))
    }
  }
  xs.sort((m, n) => m - n)
  let bestMid = ring[0].x
  let bestWidth = -1
  for (let i = 0; i + 1 < xs.length; i += 2) {
    const width = xs[i + 1] - xs[i]
    if (width > bestWidth) {
      bestWidth = width
      bestMid = (xs[i] + xs[i + 1]) / 2
    }
  }
  return { x: bestMid, y }
}
