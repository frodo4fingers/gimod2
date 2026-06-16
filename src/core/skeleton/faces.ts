import type { Point } from '../plc/interior-point'

export interface Segment {
  a: Point
  b: Point
}

// 8-connected Bresenham; paints each visited cell via `plot`.
function drawLine(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  plot: (x: number, y: number) => void,
): void {
  let ax = Math.round(x0)
  let ay = Math.round(y0)
  const bx = Math.round(x1)
  const by = Math.round(y1)
  const dx = Math.abs(bx - ax)
  const dy = Math.abs(by - ay)
  const sx = ax < bx ? 1 : -1
  const sy = ay < by ? 1 : -1
  let err = dx - dy
  while (true) {
    plot(ax, ay)
    if (ax === bx && ay === by) break
    const e2 = 2 * err
    if (e2 > -dy) {
      err -= dy
      ax += sx
    }
    if (e2 < dx) {
      err += dx
      ay += sy
    }
  }
}

// Multi-source BFS distance to the nearest wall pixel (4-connectivity).
function wallDistance(wall: Uint8Array, width: number, height: number): Int32Array {
  const dist = new Int32Array(width * height).fill(1 << 30)
  const queue: number[] = []
  for (let i = 0; i < wall.length; i++) {
    if (wall[i]) {
      dist[i] = 0
      queue.push(i)
    }
  }
  for (let head = 0; head < queue.length; head++) {
    const p = queue[head]
    const x = p % width
    const y = (p - x) / width
    const nb = [
      x > 0 ? p - 1 : -1,
      x < width - 1 ? p + 1 : -1,
      y > 0 ? p - width : -1,
      y < height - 1 ? p + width : -1,
    ]
    for (const q of nb) {
      if (q >= 0 && dist[q] > dist[p] + 1) {
        dist[q] = dist[p] + 1
        queue.push(q)
      }
    }
  }
  return dist
}

// Rasterize segments as walls, flood-fill the gaps into faces (4-connectivity so a
// face cannot leak through a diagonal wall), drop any face touching the image border
// (the open top = background), and return the deepest-interior pixel of each kept face.
export function facesToMarkers(
  segments: ReadonlyArray<Segment>,
  width: number,
  height: number,
): Point[] {
  const wall = new Uint8Array(width * height)
  const plot = (x: number, y: number): void => {
    if (x >= 0 && x < width && y >= 0 && y < height) wall[y * width + x] = 1
  }
  for (const s of segments) drawLine(s.a.x, s.a.y, s.b.x, s.b.y, plot)

  const dist = wallDistance(wall, width, height)
  const labels = new Int32Array(width * height)
  const markers: Point[] = []
  const stack: number[] = []
  let count = 0

  for (let seed = 0; seed < wall.length; seed++) {
    if (wall[seed] || labels[seed]) continue
    count++
    labels[seed] = count
    stack.length = 0
    stack.push(seed)
    let touchesBorder = false
    let bestIdx = seed
    let bestDist = -1
    while (stack.length > 0) {
      const p = stack.pop()
      if (p === undefined) break
      const x = p % width
      const y = (p - x) / width
      if (x === 0 || x === width - 1 || y === 0 || y === height - 1) touchesBorder = true
      if (dist[p] > bestDist) {
        bestDist = dist[p]
        bestIdx = p
      }
      const nb = [
        x > 0 ? p - 1 : -1,
        x < width - 1 ? p + 1 : -1,
        y > 0 ? p - width : -1,
        y < height - 1 ? p + width : -1,
      ]
      for (const q of nb) {
        if (q >= 0 && !wall[q] && !labels[q]) {
          labels[q] = count
          stack.push(q)
        }
      }
    }
    if (touchesBorder) continue // background
    markers.push({ x: bestIdx % width, y: (bestIdx - (bestIdx % width)) / width })
  }
  return markers
}
