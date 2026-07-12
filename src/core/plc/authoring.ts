import { splitEdge } from './edit'
import type { PLCGraph } from './graph'
import { type Point, interiorPoint, projectToSegment } from './interior-point'

export interface DrawVertex {
  x: number
  y: number
  nodeId?: number // set when the gesture already snapped this vertex to an existing node
}

function nearestNodeId(g: PLCGraph, x: number, y: number, tol: number): number | null {
  let best: number | null = null
  let bestD = tol * tol
  for (const n of g.nodes) {
    const d = (n.x - x) ** 2 + (n.y - y) ** 2
    if (d <= bestD) {
      bestD = d
      best = n.id
    }
  }
  return best
}

function nearestEdgeId(
  g: PLCGraph,
  x: number,
  y: number,
  tol: number,
): { id: number; x: number; y: number } | null {
  let best: { id: number; x: number; y: number } | null = null
  let bestD = tol * tol
  for (const e of g.edges) {
    const a = g.nodes[e.n1]
    const b = g.nodes[e.n2]
    if (!a || !b) continue
    const pr = projectToSegment(x, y, a.x, a.y, b.x, b.y)
    if (pr.d2 <= bestD) {
      bestD = pr.d2
      best = { id: e.id, x: pr.x, y: pr.y }
    }
  }
  return best
}

function appendNode(g: PLCGraph, x: number, y: number): [PLCGraph, number] {
  const id = g.nodes.length
  return [{ ...g, nodes: [...g.nodes, { id, x, y }] }, id]
}

// Add an edge between two existing node ids, unless it already exists (either orientation)
// or is a self-loop. Keeps edge ids dense.
function appendEdge(g: PLCGraph, n1: number, n2: number): PLCGraph {
  if (n1 === n2) return g
  const dup = g.edges.some((e) => (e.n1 === n1 && e.n2 === n2) || (e.n1 === n2 && e.n2 === n1))
  if (dup) return g
  return { ...g, edges: [...g.edges, { id: g.edges.length, n1, n2 }] }
}

// Resolve each drawn vertex to a concrete node id against the graph built so far:
// (1) explicit nodeId from the gesture, (2) a node within snapTol, (3) an edge within
// snapTol -> split it and bind to the new node, (4) otherwise a fresh node. Shared by the
// closed (addPolygon) and open (addPolyline) ops. Only appends nodes, so the dense-id
// invariant holds. snapTol 0 disables snapping entirely (freehand keeps every point).
function resolveVertices(
  g: PLCGraph,
  verts: DrawVertex[],
  tol: number,
): { graph: PLCGraph; ids: number[]; ring: Point[] } {
  let w = g
  const ids: number[] = []
  const ring: Point[] = []
  for (const v of verts) {
    let id: number
    if (v.nodeId !== undefined && w.nodes[v.nodeId]) {
      id = v.nodeId
    } else {
      const node = nearestNodeId(w, v.x, v.y, tol)
      if (node !== null) {
        id = node
      } else {
        const edge = nearestEdgeId(w, v.x, v.y, tol)
        if (edge) {
          id = w.nodes.length // splitEdge appends the new node at this index
          w = splitEdge(w, edge.id, edge.x, edge.y)
        } else {
          const res = appendNode(w, v.x, v.y)
          w = res[0]
          id = res[1]
        }
      }
    }
    ids.push(id)
    const n = w.nodes[id]
    ring.push({ x: n.x, y: n.y })
  }
  return { graph: w, ids, ring }
}

// Draw a closed polygon: resolve vertices, close the ring (shared sides deduped), and drop
// a region marker at a guaranteed-interior point. Pure and immutable.
export function addPolygon(
  g: PLCGraph,
  verts: DrawVertex[],
  opts: { snapTol?: number } = {},
): PLCGraph {
  if (verts.length < 3) return g
  const { graph, ids, ring } = resolveVertices(g, verts, opts.snapTol ?? 6)
  let w = graph
  for (let i = 0; i < ids.length; i++) {
    w = appendEdge(w, ids[i], ids[(i + 1) % ids.length])
  }
  const marker = w.regions.reduce((m, r) => Math.max(m, r.marker), 0) + 1
  const p = interiorPoint(ring)
  w = {
    ...w,
    regions: [
      ...w.regions,
      { id: w.regions.length, x: p.x, y: p.y, marker, attribute: 0, kind: 'region' as const },
    ],
  }
  return w
}

// Draw an open polyline: resolve vertices and connect them in sequence, without closing the
// ring or adding a region. The chain becomes internal constraint segments in the PLC.
export function addPolyline(
  g: PLCGraph,
  verts: DrawVertex[],
  opts: { snapTol?: number } = {},
): PLCGraph {
  if (verts.length < 2) return g
  const { graph, ids } = resolveVertices(g, verts, opts.snapTol ?? 6)
  let w = graph
  for (let i = 0; i + 1 < ids.length; i++) {
    w = appendEdge(w, ids[i], ids[i + 1])
  }
  return w
}
