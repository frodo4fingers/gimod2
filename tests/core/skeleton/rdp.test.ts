import { describe, expect, it } from 'vitest'
import { rdp } from '../../../src/core/skeleton/rdp'

describe('rdp', () => {
  it('collapses a collinear run to its endpoints', () => {
    const out = rdp(
      [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 2, y: 0 },
        { x: 3, y: 0 },
      ],
      0.5,
    )
    expect(out).toEqual([
      { x: 0, y: 0 },
      { x: 3, y: 0 },
    ])
  })

  it('keeps a real corner', () => {
    const out = rdp(
      [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 2, y: 0 },
        { x: 2, y: 1 },
        { x: 2, y: 2 },
      ],
      0.5,
    )
    expect(out).toEqual([
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 2 },
    ])
  })
})
