import { describe, expect, it } from 'vitest'
import { snapLooseEnds } from '../../../src/core/skeleton/snap'

describe('snapLooseEnds', () => {
  it('docks endpoints near a border onto it', () => {
    const out = snapLooseEnds(
      [
        [
          { x: 1, y: 3 },
          { x: 5, y: 3 },
        ],
      ],
      7,
      7,
      2,
    )
    expect(out).toHaveLength(1)
    expect(out[0][0]).toEqual({ x: 0, y: 3 }) // left end snapped
    expect(out[0][1]).toEqual({ x: 6, y: 3 }) // right end snapped
  })

  it('drops an isolated short stub far from everything', () => {
    const out = snapLooseEnds(
      [
        [
          { x: 3, y: 3 },
          { x: 3, y: 4 },
        ],
      ],
      20,
      20,
      2,
    )
    expect(out).toHaveLength(0)
  })
})
