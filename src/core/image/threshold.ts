export interface BinaryImage {
  data: Uint8Array // 1 = foreground (line), 0 = background
  width: number
  height: number
}

// Shared band: foreground where the gray value is within [lo, hi].
// Black lines on a light background → lo small, hi the cutoff.
export function binarize(
  gray: Uint8Array,
  width: number,
  height: number,
  lo: number,
  hi: number,
): BinaryImage {
  const data = new Uint8Array(width * height)
  for (let i = 0; i < data.length; i++) {
    const v = gray[i]
    data[i] = v >= lo && v <= hi ? 1 : 0
  }
  return { data, width, height }
}
