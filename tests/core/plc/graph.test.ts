import { describe, expect, it } from 'vitest'
import { addEdge, addNode, emptyGraph, polygonArea } from '../../../src/core/plc/graph'

describe('PLCGraph', () => {
  it('emptyGraph has empty collections', () => {
    const g = emptyGraph()
    expect(g).toEqual({ nodes: [], edges: [], regions: [], holes: [] })
  })

  it('addNode assigns incrementing ids and stores coords', () => {
    const g = emptyGraph()
    expect(addNode(g, 1, 2)).toBe(0)
    expect(addNode(g, 3, 4)).toBe(1)
    expect(g.nodes).toEqual([
      { id: 0, x: 1, y: 2 },
      { id: 1, x: 3, y: 4 },
    ])
  })

  it('addEdge assigns incrementing ids and stores endpoints', () => {
    const g = emptyGraph()
    addNode(g, 0, 0)
    addNode(g, 1, 0)
    expect(addEdge(g, 0, 1, 5)).toBe(0)
    expect(g.edges).toEqual([{ id: 0, n1: 0, n2: 1, marker: 5 }])
  })

  it('polygonArea of a unit square is 1', () => {
    expect(
      polygonArea([
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 1, y: 1 },
        { x: 0, y: 1 },
      ]),
    ).toBeCloseTo(1)
  })
})
