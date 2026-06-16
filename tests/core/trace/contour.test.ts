import { describe, expect, it } from 'vitest'
import type { BinaryImage } from '../../../src/core/image/threshold'
import { labelComponents } from '../../../src/core/trace/components'
import { simplifyCollinear, traceContour } from '../../../src/core/trace/contour'

function bin(width: number, height: number, pixels: number[]): BinaryImage {
  return { data: new Uint8Array(pixels), width, height }
}

describe('traceContour', () => {
  it('single pixel traces to its 4 corners', () => {
    const map = labelComponents(bin(1, 1, [1]))
    expect(traceContour(map, 1)).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ])
  })

  it('filled square collapses to 4 corners after collinear simplification', () => {
    // 3x3 all foreground
    const map = labelComponents(bin(3, 3, [1, 1, 1, 1, 1, 1, 1, 1, 1]))
    const ring = simplifyCollinear(traceContour(map, 1))
    expect(ring).toEqual([
      { x: 0, y: 0 },
      { x: 3, y: 0 },
      { x: 3, y: 3 },
      { x: 0, y: 3 },
    ])
  })
})
