import { describe, expect, it } from 'vitest'
import { downscale, toGrayscale } from '../../../src/core/image/raster'

// 2x1 RGBA: black pixel then white pixel
const img = {
  data: new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]),
  width: 2,
  height: 1,
}

describe('raster', () => {
  it('toGrayscale uses luma weights', () => {
    const g = toGrayscale(img)
    expect(Array.from(g)).toEqual([0, 255])
  })

  it('downscale caps the longest side and keeps aspect ratio', () => {
    const big = { data: new Uint8ClampedArray(40 * 20 * 4), width: 40, height: 20 }
    const small = downscale(big, 10)
    expect(small.width).toBe(10)
    expect(small.height).toBe(5)
  })

  it('downscale returns the original when already small enough', () => {
    const out = downscale(img, 100)
    expect(out.width).toBe(2)
    expect(out.height).toBe(1)
  })
})
