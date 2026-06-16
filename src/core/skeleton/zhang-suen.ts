import type { BinaryImage } from '../image/threshold'

// Zhang-Suen two-subpass thinning of foreground (1) pixels to a 1-px skeleton.
export function skeletonize(bin: BinaryImage): BinaryImage {
  const { width, height } = bin
  const data = Uint8Array.from(bin.data, (v) => (v ? 1 : 0))
  const at = (x: number, y: number): number =>
    x >= 0 && x < width && y >= 0 && y < height ? data[y * width + x] : 0

  // Ordered neighbourhood P2..P9 (N, NE, E, SE, S, SW, W, NW).
  const ring = (x: number, y: number): number[] => [
    at(x, y - 1), // P2
    at(x + 1, y - 1), // P3
    at(x + 1, y), // P4
    at(x + 1, y + 1), // P5
    at(x, y + 1), // P6
    at(x - 1, y + 1), // P7
    at(x - 1, y), // P8
    at(x - 1, y - 1), // P9
  ]
  const transitions = (p: number[]): number => {
    let c = 0
    for (let i = 0; i < 8; i++) if (p[i] === 0 && p[(i + 1) % 8] === 1) c++
    return c
  }

  const toDelete: number[] = []
  let changed = true
  while (changed) {
    changed = false
    for (let step = 0; step < 2; step++) {
      toDelete.length = 0
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (data[y * width + x] !== 1) continue
          const p = ring(x, y)
          const b = p[0] + p[1] + p[2] + p[3] + p[4] + p[5] + p[6] + p[7]
          if (b < 2 || b > 6) continue
          if (transitions(p) !== 1) continue
          // p indices: P2=0, P4=2, P6=4, P8=6
          if (step === 0) {
            if (p[0] * p[2] * p[4] !== 0) continue // P2·P4·P6
            if (p[2] * p[4] * p[6] !== 0) continue // P4·P6·P8
          } else {
            if (p[0] * p[2] * p[6] !== 0) continue // P2·P4·P8
            if (p[0] * p[4] * p[6] !== 0) continue // P2·P6·P8
          }
          toDelete.push(y * width + x)
        }
      }
      if (toDelete.length > 0) {
        changed = true
        for (const idx of toDelete) data[idx] = 0
      }
    }
  }
  return { data, width, height }
}
