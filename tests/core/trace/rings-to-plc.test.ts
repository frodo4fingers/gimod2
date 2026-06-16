import { describe, expect, it } from 'vitest'
import { pointInPolygon } from '../../../src/core/plc/interior-point'
import { ringsToPlc } from '../../../src/core/trace/rings-to-plc'

const square = [
  { x: 0, y: 0 },
  { x: 4, y: 0 },
  { x: 4, y: 4 },
  { x: 0, y: 4 },
]

describe('ringsToPlc', () => {
  it('turns one ring into a closed region with an interior marker', () => {
    const g = ringsToPlc([square])
    expect(g.nodes).toHaveLength(4)
    expect(g.edges).toHaveLength(4)
    expect(g.edges[3]).toMatchObject({ n1: 3, n2: 0 }) // closed loop
    expect(g.regions).toHaveLength(1)
    expect(g.regions[0].marker).toBe(1)
    expect(g.regions[0].kind).toBe('region')
    expect(pointInPolygon(g.regions[0], square)).toBe(true)
  })

  it('assigns sequential markers and skips degenerate rings', () => {
    const tiny = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ]
    const g = ringsToPlc([square, tiny, square])
    expect(g.regions.map((r) => r.marker)).toEqual([1, 2])
  })
})
