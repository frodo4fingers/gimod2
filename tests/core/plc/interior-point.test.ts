import { describe, expect, it } from 'vitest'
import { interiorPoint, pointInPolygon } from '../../../src/core/plc/interior-point'

const square = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 },
]

// U-shape: centroid falls OUTSIDE the polygon (the old X-Wing bug case)
const uShape = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 7, y: 10 },
  { x: 7, y: 3 },
  { x: 3, y: 3 },
  { x: 3, y: 10 },
  { x: 0, y: 10 },
]

describe('interiorPoint', () => {
  it('square: returned point is inside', () => {
    expect(pointInPolygon(interiorPoint(square), square)).toBe(true)
  })

  it('U-shape: returned point is inside even though centroid is not', () => {
    const centroid = {
      x: uShape.reduce((s, p) => s + p.x, 0) / uShape.length,
      y: uShape.reduce((s, p) => s + p.y, 0) / uShape.length,
    }
    expect(pointInPolygon(centroid, uShape)).toBe(false) // proves the trap exists
    expect(pointInPolygon(interiorPoint(uShape), uShape)).toBe(true)
  })
})
