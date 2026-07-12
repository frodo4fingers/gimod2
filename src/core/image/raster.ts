export interface RasterImage {
  data: Uint8ClampedArray<ArrayBuffer> // RGBA
  width: number
  height: number
}

export function toGrayscale(img: RasterImage): Uint8Array {
  const { data, width, height } = img
  const out = new Uint8Array(width * height)
  for (let i = 0; i < width * height; i++) {
    const r = data[i * 4]
    const g = data[i * 4 + 1]
    const b = data[i * 4 + 2]
    out[i] = (0.299 * r + 0.587 * g + 0.114 * b) | 0
  }
  return out
}

// A uniformly filled opaque image — the blank drawing canvas. Reusing the RasterImage
// source slot means overlay sizing, export flipY, faces view and save/load all work with
// no special-casing for "no image".
export function blankImage(
  width: number,
  height: number,
  rgb: [number, number, number] = [240, 240, 242],
): RasterImage {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = rgb[0]
    data[i * 4 + 1] = rgb[1]
    data[i * 4 + 2] = rgb[2]
    data[i * 4 + 3] = 255
  }
  return { data, width, height }
}

export function downscale(img: RasterImage, maxSide: number): RasterImage {
  const longest = Math.max(img.width, img.height)
  if (longest <= maxSide) return img
  const factor = maxSide / longest
  const width = Math.max(1, Math.round(img.width * factor))
  const height = Math.max(1, Math.round(img.height * factor))
  const out = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    const sy = Math.min(img.height - 1, Math.floor(y / factor))
    for (let x = 0; x < width; x++) {
      const sx = Math.min(img.width - 1, Math.floor(x / factor))
      const si = (sy * img.width + sx) * 4
      const di = (y * width + x) * 4
      out[di] = img.data[si]
      out[di + 1] = img.data[si + 1]
      out[di + 2] = img.data[si + 2]
      out[di + 3] = img.data[si + 3]
    }
  }
  return { data: out, width, height }
}
