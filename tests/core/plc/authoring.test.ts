import { describe, expect, it } from 'vitest'
import { addPolygon, addPolyline } from '../../../src/core/plc/authoring'
import { type PLCGraph, addEdge, addNode, emptyGraph } from '../../../src/core/plc/graph'
import { pointInPolygon } from '../../../src/core/plc/interior-point'

// A closed square already in the graph (4 nodes 0..3, 4 edges), for snap tests.
function square(): PLCGraph {
  const g = emptyGraph()
  addNode(g, 0, 0)
  addNode(g, 10, 0)
  addNode(g, 10, 10)
  addNode(g, 0, 10)
  addEdge(g, 0, 1)
  addEdge(g, 1, 2)
  addEdge(g, 2, 3)
  addEdge(g, 3, 0)
  return g
}

describe('addPolygon', () => {
  it('adds a fresh square: 4 nodes, 4 edges, 1 region with the marker inside', () => {
    const out = addPolygon(emptyGraph(), [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ])
    expect(out.nodes).toHaveLength(4)
    expect(out.edges).toHaveLength(4)
    expect(out.regions).toHaveLength(1)
    const r = out.regions[0]
    expect(r.marker).toBe(1)
    expect(r.kind).toBe('region')
    expect(pointInPolygon({ x: r.x, y: r.y }, out.nodes)).toBe(true)
  })

  it('places the marker inside a concave (L-shaped) polygon', () => {
    const ring = [
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 30, y: 10 },
      { x: 10, y: 10 },
      { x: 10, y: 30 },
      { x: 0, y: 30 },
    ]
    const out = addPolygon(emptyGraph(), ring)
    const r = out.regions[0]
    expect(pointInPolygon({ x: r.x, y: r.y }, ring)).toBe(true)
  })

  it('rejects rings with fewer than 3 vertices (returns the input)', () => {
    const g = emptyGraph()
    expect(
      addPolygon(g, [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ]),
    ).toBe(g)
  })

  it('snaps a vertex within tolerance to an existing node (no duplicate node)', () => {
    const g = square() // node 1 at (10,0)
    const out = addPolygon(
      g,
      [
        { x: 10, y: 0 }, // near existing node 1 -> reuse
        { x: 20, y: 0 },
        { x: 20, y: 10 },
      ],
      { snapTol: 3 },
    )
    // 2 new nodes (20,0),(20,10); node (10,0) reused -> total 6, not 7.
    expect(out.nodes).toHaveLength(6)
    expect(out.nodes.map((n) => n.id)).toEqual([0, 1, 2, 3, 4, 5]) // dense ids
  })

  it('honours an explicit nodeId snap from the gesture', () => {
    const g = square()
    const out = addPolygon(g, [
      { x: 999, y: 999, nodeId: 2 }, // gesture says "this is node 2" regardless of coords
      { x: 20, y: 0 },
      { x: 20, y: 10 },
    ])
    expect(out.nodes).toHaveLength(6) // node 2 reused
    expect(out.edges.some((e) => e.n1 === 2 || e.n2 === 2)).toBe(true)
  })

  it('does not add a parallel edge where one already exists (shared boundary dedup)', () => {
    const g = square() // edge 0-1 already exists
    const before = g.edges.length
    const out = addPolygon(
      g,
      [
        { x: 0, y: 0 }, // node 0
        { x: 10, y: 0 }, // node 1 -> segment 0-1 already exists, must not duplicate
        { x: 5, y: -10 },
      ],
      { snapTol: 3 },
    )
    // New edges: 1-(5,-10) and (5,-10)-0. The 0-1 side is deduped. So +2 edges only.
    expect(out.edges).toHaveLength(before + 2)
  })

  it('splits an existing edge when a vertex lands on it', () => {
    const g = square() // edge 0 is 0-1 from (0,0) to (10,0)
    const out = addPolygon(
      g,
      [
        { x: 5, y: 0 }, // on edge 0 -> split it, bind to the new node
        { x: 5, y: -10 },
        { x: 0, y: -10 },
      ],
      { snapTol: 2 },
    )
    // splitEdge adds 1 node (the split point) + our 2 fresh nodes = 3 new -> 7 total.
    expect(out.nodes).toHaveLength(7)
    expect(out.nodes.map((n) => n.id)).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(out.edges.map((e) => e.id)).toEqual(out.edges.map((_, i) => i))
  })

  it('is immutable (does not touch the input graph)', () => {
    const g = square()
    const n = g.nodes.length
    addPolygon(g, [
      { x: 40, y: 40 },
      { x: 50, y: 40 },
      { x: 50, y: 50 },
    ])
    expect(g.nodes).toHaveLength(n)
    expect(g.regions).toHaveLength(0)
  })
})

describe('addPolyline', () => {
  it('connects points in an open chain: no closing edge, no region', () => {
    const out = addPolyline(emptyGraph(), [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ])
    expect(out.nodes).toHaveLength(3)
    expect(out.edges).toHaveLength(2) // open: 2 segments, not 3
    expect(out.regions).toHaveLength(0)
  })

  it('a single segment needs exactly two points', () => {
    const out = addPolyline(emptyGraph(), [
      { x: 0, y: 0 },
      { x: 5, y: 5 },
    ])
    expect(out.edges).toHaveLength(1)
  })

  it('rejects fewer than 2 vertices (returns the input)', () => {
    const g = emptyGraph()
    expect(addPolyline(g, [{ x: 0, y: 0 }])).toBe(g)
  })

  it('snaps an endpoint onto an existing node so the chain connects', () => {
    const g = square() // node 1 at (10,0)
    const out = addPolyline(
      g,
      [
        { x: 10, y: 0 }, // snaps to node 1
        { x: 20, y: 20 },
      ],
      { snapTol: 3 },
    )
    expect(out.nodes).toHaveLength(5) // only (20,20) is new
    expect(out.edges).toHaveLength(5) // 4 square edges + 1 new segment
  })
})
