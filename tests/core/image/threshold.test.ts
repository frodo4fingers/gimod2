import { describe, expect, it } from 'vitest'
import { binarize } from '../../../src/core/image/threshold'

describe('binarize', () => {
  it('marks pixels inside [lo, hi] as foreground', () => {
    const gray = new Uint8Array([0, 50, 100, 200])
    const bin = binarize(gray, 4, 1, 0, 80)
    expect(Array.from(bin.data)).toEqual([1, 1, 0, 0])
    expect(bin.width).toBe(4)
    expect(bin.height).toBe(1)
  })
})
