import { describe, expect, it } from 'vitest'
import type { RasterImage } from '../../../src/core/image/raster'
import { colorSeams, denoiseLabels, quantizeColors } from '../../../src/core/image/segment'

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

  it('merges two near-identical frequent colors into one palette entry', () => {
    // One perceptual band split across a 4-bit bucket edge: (188,130,40) and
    // (206,130,40) land in different 12-bit buckets but are < mergeDist apart, so
    // they collapse to a single layer instead of fighting over the band. A distinct
    // color stays separate.
    const a = [188, 130, 40]
    const b = [206, 130, 40]
    const img = raster(6, 1, [a, a, b, b, WHITE, WHITE])
    const q = quantizeColors(img)
    expect(q.palette).toHaveLength(2)
    expect(q.labels[0]).toBe(q.labels[2]) // a and b share one label
    expect(q.labels[0]).not.toBe(q.labels[4]) // white is its own layer
  })

  it('drops a sub-threshold antialiased pixel and snaps it to the nearest layer', () => {
    // 4 black, 1 mid-gray, 4 white. minFraction 0.3 -> minCount 2, so gray (count 1) is excluded.
    const img = raster(9, 1, [
      BLACK,
      BLACK,
      BLACK,
      BLACK,
      [128, 128, 128],
      WHITE,
      WHITE,
      WHITE,
      WHITE,
    ])
    const q = quantizeColors(img, 0.3)
    expect(q.palette).toHaveLength(2)
    // gray (128) is nearer white (255) than black (0), so it joins the white layer.
    expect(q.labels[4]).toBe(q.labels[5])
  })
})

describe('denoiseLabels', () => {
  const pal: Array<[number, number, number]> = [
    [0, 0, 0],
    [255, 255, 255],
  ]

  it('dissolves a sub-threshold speck into its dominant neighbour', () => {
    // 6x6 all label 0 except one stray label-1 pixel at the centre. Threshold for
    // 36 px is the 16 px floor, so the size-1 speck merges back into label 0.
    const labels = new Int32Array(36) // all 0
    labels[14] = 1 // (x=2,y=2)
    const out = denoiseLabels({ labels, palette: pal, width: 6, height: 6 })
    expect(out.labels[14]).toBe(0)
    expect(Array.from(out.labels).every((l) => l === 0)).toBe(true)
  })

  it('leaves a large region untouched', () => {
    // Left half label 0, right half label 1: both 18 px, above the 16 px floor.
    const labels = new Int32Array(36)
    for (let y = 0; y < 6; y++) for (let x = 3; x < 6; x++) labels[y * 6 + x] = 1
    const out = denoiseLabels({ labels, palette: pal, width: 6, height: 6 })
    expect(Array.from(out.labels)).toEqual(Array.from(labels))
  })
})

describe('colorSeams', () => {
  it('marks both pixels straddling a horizontal label change', () => {
    const labels = Int32Array.from([0, 0, 1, 1])
    const seams = colorSeams({ labels, width: 4, height: 1 })
    expect(Array.from(seams.data)).toEqual([0, 1, 1, 0])
  })

  it('marks the seam between two stacked regions', () => {
    // 3x3, top row label 0, middle+bottom label 1 -> seam on rows 0 and 1.
    const labels = Int32Array.from([0, 0, 0, 1, 1, 1, 1, 1, 1])
    const seams = colorSeams({ labels, width: 3, height: 3 })
    expect(Array.from(seams.data.slice(0, 3))).toEqual([1, 1, 1]) // row 0 all seam
    expect(Array.from(seams.data.slice(3, 6))).toEqual([1, 1, 1]) // row 1 all seam
    expect(Array.from(seams.data.slice(6, 9))).toEqual([0, 0, 0]) // row 2 interior
  })
})
