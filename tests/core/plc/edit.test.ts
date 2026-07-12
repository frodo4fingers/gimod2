import { describe, expect, it } from 'vitest'
import {
  connectNodes,
  connectedComponent,
  deleteEdge,
  deleteNode,
  deleteNodes,
  moveNode,
  splitEdge,
} from '../../../src/core/plc/edit'
import { type PLCGraph, addEdge, addNode, emptyGraph } from '../../../src/core/plc/graph'

// A 4-node open chain 0-1-2-3 (three edges).
function chain(): PLCGraph {
  const g = emptyGraph()
  addNode(g, 0, 0)
  addNode(g, 10, 0)
  addNode(g, 20, 0)
  addNode(g, 30, 0)
  addEdge(g, 0, 1)
  addEdge(g, 1, 2)
  addEdge(g, 2, 3)
  return g
}

describe('plc edit', () => {
  it('moveNode relocates one node and leaves the input untouched', () => {
    const g = chain()
    const out = moveNode(g, 1, 99, 88)
    expect(out.nodes[1]).toEqual({ id: 1, x: 99, y: 88 })
    expect(g.nodes[1]).toEqual({ id: 1, x: 10, y: 0 }) // immutable
  })

  it('deleteNode drops incident edges and reindexes the rest', () => {
    const out = deleteNode(chain(), 1) // node 1 sits between edges 0 and 1
    expect(out.nodes.map((n) => n.id)).toEqual([0, 1, 2]) // dense
    // Only edge 2-3 (now remapped) survives; the two edges touching node 1 are gone.
    expect(out.edges).toHaveLength(1)
    expect(out.edges[0]).toMatchObject({ id: 0, n1: 1, n2: 2 })
  })

  it('deleteEdge removes one edge and keeps ids dense', () => {
    const out = deleteEdge(chain(), 1)
    expect(out.edges.map((e) => e.id)).toEqual([0, 1])
    expect(out.nodes).toHaveLength(4) // nodes untouched
  })

  it('connectNodes adds an edge but rejects self-loops and duplicates', () => {
    const g = chain()
    const out = connectNodes(g, 0, 3)
    expect(out.edges).toHaveLength(4)
    expect(connectNodes(out, 3, 0).edges).toHaveLength(4) // duplicate (reversed)
    expect(connectNodes(out, 2, 2).edges).toHaveLength(4) // self-loop
  })

  it('deleteNodes removes a whole set and reindexes the survivors', () => {
    const g = emptyGraph()
    for (let i = 0; i < 5; i++) addNode(g, i, 0)
    addEdge(g, 0, 1) // triangle 0-1-2
    addEdge(g, 1, 2)
    addEdge(g, 2, 0)
    addEdge(g, 3, 4) // separate segment 3-4
    const out = deleteNodes(g, new Set([0, 1, 2]))
    expect(out.nodes.map((n) => n.id)).toEqual([0, 1]) // old 3,4 remapped to 0,1
    expect(out.edges).toHaveLength(1)
    expect(out.edges[0]).toMatchObject({ id: 0, n1: 0, n2: 1 })
  })

  it('connectedComponent gathers every node reachable through edges', () => {
    const g = emptyGraph()
    for (let i = 0; i < 5; i++) addNode(g, i, 0)
    addEdge(g, 0, 1) // triangle 0-1-2
    addEdge(g, 1, 2)
    addEdge(g, 2, 0)
    addEdge(g, 3, 4) // separate segment 3-4
    expect([...connectedComponent(g, 0)].sort((a, b) => a - b)).toEqual([0, 1, 2])
    expect([...connectedComponent(g, 4)].sort((a, b) => a - b)).toEqual([3, 4])
  })

  it('splitEdge inserts a node and replaces the edge with two', () => {
    const out = splitEdge(chain(), 0, 5, 0) // split edge 0 (nodes 0-1)
    expect(out.nodes).toHaveLength(5)
    expect(out.nodes[4]).toEqual({ id: 4, x: 5, y: 0 })
    expect(out.edges).toHaveLength(4)
    const touchingNew = out.edges.filter((e) => e.n1 === 4 || e.n2 === 4)
    expect(touchingNew).toHaveLength(2)
    expect(out.edges.map((e) => e.id)).toEqual([0, 1, 2, 3]) // dense
  })
})
