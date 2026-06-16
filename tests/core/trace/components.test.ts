import { describe, expect, it } from 'vitest'
import type { BinaryImage } from '../../../src/core/image/threshold'
import { labelComponents } from '../../../src/core/trace/components'

function bin(width: number, height: number, pixels: number[]): BinaryImage {
  return { data: new Uint8Array(pixels), width, height }
}

describe('labelComponents', () => {
  it('labels two separated runs as two components (4-connectivity)', () => {
    // row: fg, bg, fg, fg  → component 1 = {0}, component 2 = {2,3}
    const map = labelComponents(bin(4, 1, [1, 0, 1, 1]))
    expect(map.count).toBe(2)
    expect(Array.from(map.labels)).toEqual([1, 0, 2, 2])
  })

  it('does not connect diagonal-only neighbours', () => {
    // 2x2: fg at (0,0) and (1,1) touch only diagonally → two components
    const map = labelComponents(bin(2, 2, [1, 0, 0, 1]))
    expect(map.count).toBe(2)
  })
})
