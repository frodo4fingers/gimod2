import type { RasterImage } from '../../core/image/raster'
import type { BinaryImage } from '../../core/image/threshold'

export function drawImage(canvas: HTMLCanvasElement, img: RasterImage): void {
  canvas.width = img.width
  canvas.height = img.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.putImageData(new ImageData(img.data, img.width, img.height), 0, 0)
}

// Dim the source image and paint foreground pixels magenta for the live preview.
export function drawBinaryPreview(
  canvas: HTMLCanvasElement,
  src: RasterImage,
  bin: BinaryImage,
): void {
  canvas.width = bin.width
  canvas.height = bin.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const out = new Uint8ClampedArray(src.data.length)
  for (let i = 0; i < bin.data.length; i++) {
    if (bin.data[i]) {
      out[i * 4] = 226
      out[i * 4 + 1] = 0
      out[i * 4 + 2] = 116
      out[i * 4 + 3] = 255
    } else {
      out[i * 4] = src.data[i * 4] * 0.4
      out[i * 4 + 1] = src.data[i * 4 + 1] * 0.4
      out[i * 4 + 2] = src.data[i * 4 + 2] * 0.4
      out[i * 4 + 3] = 255
    }
  }
  ctx.putImageData(new ImageData(out, bin.width, bin.height), 0, 0)
}
