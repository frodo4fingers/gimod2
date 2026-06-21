import { describe, expect, it } from 'vitest'
import { addEdge, addNode, addRegion, emptyGraph } from '../../../src/core/plc/graph'
import { writePoly } from '../../../src/core/poly/write'

describe('writePoly', () => {
  it('emits a Triangle .poly with y flipped, one region, no holes', () => {
    const g = emptyGraph()
    addNode(g, 0, 0)
    addNode(g, 4, 0)
    addNode(g, 4, 4)
    addNode(g, 0, 4)
    addEdge(g, 0, 1)
    addEdge(g, 1, 2)
    addEdge(g, 2, 3)
    addEdge(g, 3, 0)
    addRegion(g, { x: 2, y: 2, marker: 2, attribute: 0, kind: 'region' })

    const out = writePoly(g, { height: 10, scale: 1, flipY: true })
    expect(out).toBe(
      [
        '4 2 0 0',
        '0 0 10',
        '1 4 10',
        '2 4 6',
        '3 0 6',
        '4 0',
        '0 0 1',
        '1 1 2',
        '2 2 3',
        '3 3 0',
        '0',
        '1',
        '0 2 8 2 0',
        '',
      ].join('\n'),
    )
  })

  it('drops background regions and routes hole-kind regions into the holes section', () => {
    const g = emptyGraph()
    addRegion(g, { x: 1, y: 1, marker: 1, attribute: 0, kind: 'region' })
    addRegion(g, { x: 2, y: 2, marker: 0, attribute: 0, kind: 'background' })
    addRegion(g, { x: 3, y: 3, marker: 0, attribute: 0, kind: 'hole' })
    const out = writePoly(g, { height: 10, flipY: false })
    const lines = out.trimEnd().split('\n')
    expect(lines).toEqual(['0 2 0 0', '0 0', '1', '0 3 3', '1', '0 1 1 1 0'])
  })
})
