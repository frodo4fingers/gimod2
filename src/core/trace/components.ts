import type { BinaryImage } from '../image/threshold'

export interface ComponentMap {
  labels: Int32Array // 0 = background, 1..count = component id
  count: number
  width: number
  height: number
}

// 4-connectivity flood labeling of foreground (value 1) pixels.
export function labelComponents(bin: BinaryImage): ComponentMap {
  const { data, width, height } = bin
  const labels = new Int32Array(width * height)
  const stack: number[] = []
  let count = 0
  for (let seed = 0; seed < data.length; seed++) {
    if (data[seed] === 0 || labels[seed] !== 0) continue
    count++
    labels[seed] = count
    stack.push(seed)
    while (stack.length > 0) {
      const p = stack.pop()
      if (p === undefined) break
      const x = p % width
      const y = (p - x) / width
      const neighbours = [
        x > 0 ? p - 1 : -1,
        x < width - 1 ? p + 1 : -1,
        y > 0 ? p - width : -1,
        y < height - 1 ? p + width : -1,
      ]
      for (const q of neighbours) {
        if (q >= 0 && data[q] === 1 && labels[q] === 0) {
          labels[q] = count
          stack.push(q)
        }
      }
    }
  }
  return { labels, count, width, height }
}
