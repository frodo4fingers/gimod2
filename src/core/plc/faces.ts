import { type PLCGraph, type RegionKind, polygonArea } from './graph'
import { type Point, pointInPolygon } from './interior-point'

// Reconstruct the actual polygon faces of a PLC from its nodes + undirected edges, via
// half-edge face tracing, and assign each region marker to the face that contains it.
// This is the live-polygon view's data source and doubles as the export validator: a
// region whose marker lands in no bounded face (an open boundary) or shares a face with
// another marker (a merge) is reported as an issue.

export interface Face {
  ring: Point[] // closed polygon, ordered, no repeated final point
  area: number // absolute area
  regionId?: number // PLCRegion.id whose marker lies in this face (innermost wins)
  marker?: number
  kind?: RegionKind
}

export interface FaceIssue {
  regionId: number
  type: 'open' | 'ambiguous' // open = marker in no bounded face; ambiguous = two markers, one face
}

export interface FaceResult {
  faces: Face[] // bounded faces only (the unbounded outer face is excluded)
  issues: FaceIssue[]
}

const EPS = 1e-6

// Signed shoelace area. With the clockwise-predecessor next() rule below, bounded interior
// faces come out positive and the single unbounded outer face comes out negative, so the
// sign is how we drop the outer face. (Coordinates are image-space, y-down; the sign is
// self-consistent regardless.)
function signedArea(ring: Point[]): number {
  let s = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]
    const b = ring[(i + 1) % ring.length]
    s += a.x * b.y - b.x * a.y
  }
  return s / 2
}

export function reconstructFaces(graph: PLCGraph): FaceResult {
  const nodeById = new Map<number, { id: number; x: number; y: number }>()
  for (const n of graph.nodes) nodeById.set(n.id, n)

  // Undirected adjacency, deduped (a duplicate or self edge can't add a half-edge).
  const seen = new Set<string>()
  const adj = new Map<number, number[]>()
  const link = (a: number, b: number): void => {
    const list = adj.get(a)
    if (list) list.push(b)
    else adj.set(a, [b])
  }
  for (const e of graph.edges) {
    if (e.n1 === e.n2 || !nodeById.has(e.n1) || !nodeById.has(e.n2)) continue
    const key = e.n1 < e.n2 ? `${e.n1}-${e.n2}` : `${e.n2}-${e.n1}`
    if (seen.has(key)) continue
    seen.add(key)
    link(e.n1, e.n2)
    link(e.n2, e.n1)
  }

  // Per vertex: neighbours sorted CCW by angle, plus neighbour -> index for next().
  const order = new Map<number, number[]>()
  const indexOf = new Map<number, Map<number, number>>()
  for (const [v, neighbours] of adj) {
    const vn = nodeById.get(v)
    if (!vn) continue
    const sorted = [...neighbours].sort((a, b) => {
      const na = nodeById.get(a)
      const nb = nodeById.get(b)
      if (!na || !nb) return 0
      return Math.atan2(na.y - vn.y, na.x - vn.x) - Math.atan2(nb.y - vn.y, nb.x - vn.x)
    })
    order.set(v, sorted)
    const idx = new Map<number, number>()
    sorted.forEach((nb, i) => idx.set(nb, i))
    indexOf.set(v, idx)
  }

  // next(u->v): at v, the clockwise predecessor of u among v's CCW-sorted neighbours.
  // Following next() repeatedly traces one closed face; every half-edge is used once.
  const nextOf = (u: number, v: number): [number, number] | null => {
    const vOrder = order.get(v)
    const vIdx = indexOf.get(v)
    if (!vOrder || !vIdx) return null
    const i = vIdx.get(u)
    if (i === undefined) return null
    const deg = vOrder.length
    return [v, vOrder[(i - 1 + deg) % deg]]
  }

  const directed: Array<[number, number]> = []
  for (const [a, neighbours] of adj) for (const b of neighbours) directed.push([a, b])

  const visited = new Set<string>()
  const hkey = (a: number, b: number): string => `${a}>${b}`
  const faces: Face[] = []
  const maxSteps = directed.length + 4

  for (const [su, sv] of directed) {
    if (visited.has(hkey(su, sv))) continue
    const ringIds: number[] = []
    let u = su
    let v = sv
    let steps = 0
    while (steps++ < maxSteps) {
      if (visited.has(hkey(u, v))) break
      visited.add(hkey(u, v))
      ringIds.push(u)
      const nx = nextOf(u, v)
      if (!nx) break
      ;[u, v] = nx
      if (u === su && v === sv) break
    }
    if (ringIds.length < 3) continue
    const ring: Point[] = []
    for (const id of ringIds) {
      const n = nodeById.get(id)
      if (n) ring.push({ x: n.x, y: n.y })
    }
    if (signedArea(ring) <= EPS) continue // outer/unbounded face, or degenerate slit
    faces.push({ ring, area: polygonArea(ring) })
  }

  // Assign markers: innermost (smallest-area) containing face wins. Report open/ambiguous.
  const issues: FaceIssue[] = []
  for (const r of graph.regions) {
    if (r.kind === 'background') continue
    let best: Face | null = null
    for (const f of faces) {
      if (!pointInPolygon({ x: r.x, y: r.y }, f.ring)) continue
      if (!best || f.area < best.area) best = f
    }
    if (!best) {
      issues.push({ regionId: r.id, type: 'open' })
      continue
    }
    if (best.regionId !== undefined) {
      issues.push({ regionId: r.id, type: 'ambiguous' })
      continue
    }
    best.regionId = r.id
    best.marker = r.marker
    best.kind = r.kind
  }

  return { faces, issues }
}
