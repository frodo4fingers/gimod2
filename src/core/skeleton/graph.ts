import type { BinaryImage } from '../image/threshold'
import type { Point } from '../plc/interior-point'

export interface SkeletonGraph {
  nodes: Point[] // endpoints (8-degree 1) and junctions (8-degree >= 3)
  polylines: Point[][] // ordered point runs, each from one node to another
}

const N8: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
]

// Classify skeleton pixels by 8-neighbour degree, then trace the degree-2 runs
// between nodes (degree != 2) into ordered polylines. Each line is emitted once.
export function buildSkeletonGraph(skel: BinaryImage): SkeletonGraph {
  const { width, height, data } = skel
  const fg = (x: number, y: number): boolean =>
    x >= 0 && x < width && y >= 0 && y < height && data[y * width + x] === 1
  const degree = (x: number, y: number): number => {
    let d = 0
    for (const [dx, dy] of N8) if (fg(x + dx, y + dy)) d++
    return d
  }

  const nodeId = new Map<number, number>()
  const nodes: Point[] = []
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (fg(x, y) && degree(x, y) !== 2) {
        nodeId.set(y * width + x, nodes.length)
        nodes.push({ x, y })
      }
    }
  }

  const polylines: Point[][] = []
  const consumed = new Set<number>() // interior (degree-2) path pixels already walked
  const directEdges = new Set<string>() // node-node adjacencies (no interior pixel)
  const pair = (a: number, b: number): string => (a < b ? `${a}-${b}` : `${b}-${a}`)

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const startIdx = y * width + x
      if (!nodeId.has(startIdx)) continue
      for (const [dx, dy] of N8) {
        const nx = x + dx
        const ny = y + dy
        if (!fg(nx, ny)) continue
        const nIdx = ny * width + nx
        if (nodeId.has(nIdx)) {
          const key = pair(startIdx, nIdx)
          if (directEdges.has(key)) continue
          directEdges.add(key)
          polylines.push([
            { x, y },
            { x: nx, y: ny },
          ])
          continue
        }
        if (consumed.has(nIdx)) continue
        // Walk the degree-2 run until the next node.
        const poly: Point[] = [{ x, y }]
        let px = x
        let py = y
        let cx = nx
        let cy = ny
        while (true) {
          poly.push({ x: cx, y: cy })
          const cIdx = cy * width + cx
          if (nodeId.has(cIdx)) break
          consumed.add(cIdx)
          let foundX = -1
          let foundY = -1
          for (const [ex, ey] of N8) {
            const tx = cx + ex
            const ty = cy + ey
            if (!fg(tx, ty)) continue
            if (tx === px && ty === py) continue
            foundX = tx
            foundY = ty
            break
          }
          if (foundX < 0) break
          px = cx
          py = cy
          cx = foundX
          cy = foundY
        }
        polylines.push(poly)
      }
    }
  }
  return { nodes, polylines }
}
