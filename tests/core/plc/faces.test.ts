import { describe, expect, it } from 'vitest'
import { reconstructFaces } from '../../../src/core/plc/faces'
import { type PLCGraph, addEdge, addNode, addRegion, emptyGraph } from '../../../src/core/plc/graph'

// A closed square 0-1-2-3 (10x10) with a region marker at its centre.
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

describe('reconstructFaces', () => {
  it('reconstructs one bounded face from a square and assigns its marker', () => {
    const g = square()
    const rid = addRegion(g, { x: 5, y: 5, marker: 7, attribute: 0, kind: 'region' })
    const { faces, issues } = reconstructFaces(g)
    expect(faces).toHaveLength(1)
    expect(faces[0].area).toBeCloseTo(100)
    expect(faces[0].marker).toBe(7)
    expect(faces[0].regionId).toBe(rid)
    expect(issues).toHaveLength(0)
  })

  it('reconstructs two faces across a shared edge', () => {
    const g = square() // left square, plus a right square sharing edge 1-2
    addNode(g, 20, 0)
    addNode(g, 20, 10)
    addEdge(g, 1, 4)
    addEdge(g, 4, 5)
    addEdge(g, 5, 2)
    addRegion(g, { x: 5, y: 5, marker: 1, attribute: 0, kind: 'region' })
    addRegion(g, { x: 15, y: 5, marker: 2, attribute: 0, kind: 'region' })
    const { faces, issues } = reconstructFaces(g)
    expect(faces).toHaveLength(2)
    expect(issues).toHaveLength(0)
    expect(faces.map((f) => f.marker).sort()).toEqual([1, 2])
  })

  it('flags a region whose boundary has a gap as open', () => {
    const g = emptyGraph()
    addNode(g, 0, 0)
    addNode(g, 10, 0)
    addNode(g, 10, 10)
    addNode(g, 0, 10)
    addEdge(g, 0, 1)
    addEdge(g, 1, 2)
    addEdge(g, 2, 3) // edge 3-0 missing: the boundary is open
    const rid = addRegion(g, { x: 5, y: 5, marker: 1, attribute: 0, kind: 'region' })
    const { faces, issues } = reconstructFaces(g)
    expect(faces).toHaveLength(0)
    expect(issues).toEqual([{ regionId: rid, type: 'open' }])
  })

  it('assigns the innermost face when rings nest', () => {
    const g = emptyGraph()
    // outer ring (0,0)-(30,30)
    addNode(g, 0, 0)
    addNode(g, 30, 0)
    addNode(g, 30, 30)
    addNode(g, 0, 30)
    addEdge(g, 0, 1)
    addEdge(g, 1, 2)
    addEdge(g, 2, 3)
    addEdge(g, 3, 0)
    // inner ring (10,10)-(20,20)
    addNode(g, 10, 10)
    addNode(g, 20, 10)
    addNode(g, 20, 20)
    addNode(g, 10, 20)
    addEdge(g, 4, 5)
    addEdge(g, 5, 6)
    addEdge(g, 6, 7)
    addEdge(g, 7, 4)
    const inner = addRegion(g, { x: 15, y: 15, marker: 1, attribute: 0, kind: 'region' })
    addRegion(g, { x: 2, y: 2, marker: 2, attribute: 0, kind: 'region' })
    const { faces } = reconstructFaces(g)
    expect(faces).toHaveLength(2)
    expect(faces.find((f) => f.regionId === inner)?.area).toBeCloseTo(100)
  })
})
