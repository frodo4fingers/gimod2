import type { PLCGraph } from './graph'

// Pure, immutable PLC graph edits for the manual node/edge editor. Every function returns
// a new graph and never mutates its input. Node ids are kept dense (id === array index)
// so that edges can keep referencing nodes positionally (overlay/export read
// `nodes[edge.n1]`); deleteNode therefore reindexes the remaining nodes and remaps edges.

// Move a single node to a new position. Ids are untouched.
export function moveNode(g: PLCGraph, id: number, x: number, y: number): PLCGraph {
  return { ...g, nodes: g.nodes.map((n) => (n.id === id ? { ...n, x, y } : n)) }
}

// Remove a node together with every edge touching it. Remaining nodes are reindexed to
// stay dense and edges are remapped to the new ids.
export function deleteNode(g: PLCGraph, id: number): PLCGraph {
  const kept = g.nodes.filter((n) => n.id !== id)
  const remap = new Map<number, number>()
  kept.forEach((n, i) => remap.set(n.id, i))
  const nodes = kept.map((n, i) => ({ ...n, id: i }))
  const edges = g.edges
    .filter((e) => e.n1 !== id && e.n2 !== id)
    .map((e, i) => ({ ...e, id: i, n1: remap.get(e.n1) ?? 0, n2: remap.get(e.n2) ?? 0 }))
  return { ...g, nodes, edges }
}

// Remove several nodes at once (a whole object): drop every edge that touches any of them
// and reindex the survivors so ids stay dense. Regions are left untouched.
export function deleteNodes(g: PLCGraph, ids: ReadonlySet<number>): PLCGraph {
  const kept = g.nodes.filter((n) => !ids.has(n.id))
  const remap = new Map<number, number>()
  kept.forEach((n, i) => remap.set(n.id, i))
  const nodes = kept.map((n, i) => ({ ...n, id: i }))
  const edges = g.edges
    .filter((e) => !ids.has(e.n1) && !ids.has(e.n2))
    .map((e, i) => ({ ...e, id: i, n1: remap.get(e.n1) ?? 0, n2: remap.get(e.n2) ?? 0 }))
  return { ...g, nodes, edges }
}

// Remove a single edge, keeping edge ids dense. Nodes are untouched (loose nodes are fine
// in a PLC and can still be connected or deleted).
export function deleteEdge(g: PLCGraph, edgeId: number): PLCGraph {
  const edges = g.edges.filter((e) => e.id !== edgeId).map((e, i) => ({ ...e, id: i }))
  return { ...g, edges }
}

// Add an edge between two existing nodes. No-op for a self-loop or a duplicate (either
// orientation), so repeated shift-clicks can't pile up parallel segments.
export function connectNodes(g: PLCGraph, n1: number, n2: number): PLCGraph {
  if (n1 === n2) return g
  const dup = g.edges.some((e) => (e.n1 === n1 && e.n2 === n2) || (e.n1 === n2 && e.n2 === n1))
  if (dup) return g
  return { ...g, edges: [...g.edges, { id: g.edges.length, n1, n2 }] }
}

// All node ids reachable from `seed` through edges — one connected "object" (a drawn shape
// and anything snapped to it). Used to translate a whole shape at once.
export function connectedComponent(g: PLCGraph, seed: number): Set<number> {
  const adj = new Map<number, number[]>()
  const link = (a: number, b: number): void => {
    const l = adj.get(a)
    if (l) l.push(b)
    else adj.set(a, [b])
  }
  for (const e of g.edges) {
    link(e.n1, e.n2)
    link(e.n2, e.n1)
  }
  const seen = new Set<number>([seed])
  const queue = [seed]
  while (queue.length > 0) {
    const n = queue.pop()
    if (n === undefined) break
    for (const m of adj.get(n) ?? []) {
      if (!seen.has(m)) {
        seen.add(m)
        queue.push(m)
      }
    }
  }
  return seen
}

// Split an edge at (x, y): insert a new node there and replace the edge with two edges
// that inherit its marker. The new node is appended (its id is the next dense index).
export function splitEdge(g: PLCGraph, edgeId: number, x: number, y: number): PLCGraph {
  const target = g.edges.find((e) => e.id === edgeId)
  if (!target) return g
  const nid = g.nodes.length
  const nodes = [...g.nodes, { id: nid, x, y }]
  const edges = g.edges
    .flatMap((e) =>
      e.id === edgeId
        ? [
            { n1: e.n1, n2: nid, marker: e.marker },
            { n1: nid, n2: e.n2, marker: e.marker },
          ]
        : [{ n1: e.n1, n2: e.n2, marker: e.marker }],
    )
    .map((e, i) => ({ ...e, id: i }))
  return { ...g, nodes, edges }
}
