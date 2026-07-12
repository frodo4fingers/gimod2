import { describe, expect, it } from 'vitest'
import { blankImage } from '../../../src/core/image/raster'

describe('blankImage', () => {
  it('makes an opaque, uniformly filled RGBA image of the given size', () => {
    const img = blankImage(4, 3, [10, 20, 30])
    expect(img.width).toBe(4)
    expect(img.height).toBe(3)
    expect(img.data.length).toBe(4 * 3 * 4)
    expect([img.data[0], img.data[1], img.data[2], img.data[3]]).toEqual([10, 20, 30, 255])
    const last = (4 * 3 - 1) * 4
    expect([img.data[last], img.data[last + 1], img.data[last + 2], img.data[last + 3]]).toEqual([
      10, 20, 30, 255,
    ])
  })

  it('defaults to a light neutral grey', () => {
    const img = blankImage(1, 1)
    expect([img.data[0], img.data[1], img.data[2]]).toEqual([240, 240, 242])
  })
})
