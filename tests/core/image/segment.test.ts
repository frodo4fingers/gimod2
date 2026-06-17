import { describe, expect, it } from 'vitest'
import type { RasterImage } from '../../../src/core/image/raster'
import { quantizeColors } from '../../../src/core/image/segment'

// Build an RGBA RasterImage from a flat list of [r,g,b] triples (alpha = 255).
function raster(width: number, height: number, rgb: number[][]): RasterImage {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < rgb.length; i++) {
    data[i * 4] = rgb[i][0]
    data[i * 4 + 1] = rgb[i][1]
    data[i * 4 + 2] = rgb[i][2]
    data[i * 4 + 3] = 255
  }
  return { data: data as Uint8ClampedArray<ArrayBuffer>, width, height }
}

const BLACK = [0, 0, 0]
const WHITE = [255, 255, 255]

describe('quantizeColors', () => {
  it('labels two flat colors as two palette entries', () => {
    const img = raster(4, 1, [BLACK, BLACK, WHITE, WHITE])
    const q = quantizeColors(img)
    expect(q.palette).toHaveLength(2)
    expect(q.labels[0]).toBe(q.labels[1])
    expect(q.labels[2]).toBe(q.labels[3])
    expect(q.labels[0]).not.toBe(q.labels[2])
  })

  it('drops a sub-threshold antialiased pixel and snaps it to the nearest layer', () => {
    // 4 black, 1 mid-gray, 4 white. minFraction 0.3 -> minCount 2, so gray (count 1) is excluded.
    const img = raster(9, 1, [BLACK, BLACK, BLACK, BLACK, [128, 128, 128], WHITE, WHITE, WHITE, WHITE])
    const q = quantizeColors(img, 0.3)
    expect(q.palette).toHaveLength(2)
    // gray (128) is nearer white (255) than black (0), so it joins the white layer.
    expect(q.labels[4]).toBe(q.labels[5])
  })
})
