import { describe, expect, it } from 'vitest'
import type { BinaryImage } from '../../../src/core/image/threshold'
import { skeletonize } from '../../../src/core/skeleton/zhang-suen'

function bin(width: number, height: number, pixels: number[]): BinaryImage {
  return { data: new Uint8Array(pixels), width, height }
}

describe('skeletonize', () => {
  it('keeps a single isolated pixel', () => {
    const r = skeletonize(bin(1, 1, [1]))
    expect(Array.from(r.data)).toEqual([1])
  })

  it('thins a solid block to 1px-wide (no 2x2 foreground block remains)', () => {
    const r = skeletonize(bin(5, 5, Array(25).fill(1)))
    expect(Array.from(r.data).some((v) => v === 1)).toBe(true)
    let has2x2 = false
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        if (
          r.data[y * 5 + x] &&
          r.data[y * 5 + x + 1] &&
          r.data[(y + 1) * 5 + x] &&
          r.data[(y + 1) * 5 + x + 1]
        ) {
          has2x2 = true
        }
      }
    }
    expect(has2x2).toBe(false)
  })
})
