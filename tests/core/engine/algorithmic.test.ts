import { describe, expect, it } from 'vitest'
import { AlgorithmicEngine } from '../../../src/core/engine/algorithmic'
import type { BinaryImage } from '../../../src/core/image/threshold'

function bin(width: number, height: number, pixels: number[]): BinaryImage {
  return { data: new Uint8Array(pixels), width, height }
}

// 11x13 with two full-width horizontal separator lines (rows y=4 and y=8). Lines sit
// >tolerance (3) from every border and from each other, so snapLooseEnds keeps them as
// interior walls instead of docking them onto the frame.
function twoLineImage(): BinaryImage {
  const w = 11
  const h = 13
  const data = new Uint8Array(w * h)
  for (let x = 0; x < w; x++) {
    data[4 * w + x] = 1
    data[8 * w + x] = 1
  }
  return { data, width: w, height: h }
}

describe('AlgorithmicEngine', () => {
  it('has a name and a no-op load', async () => {
    const e = new AlgorithmicEngine()
    expect(e.name).toBe('Algorithmisch')
    await expect(e.load()).resolves.toBeUndefined()
  })

  it('material: empty input yields an empty graph', () => {
    const e = new AlgorithmicEngine()
    const g = e.extract(bin(2, 2, [0, 0, 0, 0]), { mode: 'material', tolerance: 3 })
    expect(g).toEqual({ nodes: [], edges: [], regions: [], holes: [] })
  })

  it('material: two blobs become two regions', () => {
    const e = new AlgorithmicEngine()
    const g = e.extract(bin(5, 1, [1, 1, 0, 1, 1]), { mode: 'material', tolerance: 3 })
    expect(g.regions).toHaveLength(2)
    expect(g.regions.map((r) => r.marker)).toEqual([1, 2])
  })

  it('trennlinien: empty input yields an empty graph', () => {
    const e = new AlgorithmicEngine()
    const g = e.extract(bin(4, 4, new Array(16).fill(0)), { mode: 'trennlinien', tolerance: 3 })
    expect(g).toEqual({ nodes: [], edges: [], regions: [], holes: [] })
  })

  it('trennlinien: a closed frame keeps every band between the separator lines', () => {
    const e = new AlgorithmicEngine()
    // 11x13 binary mask with two full-width separators (rows y=4, y=8). With the
    // frame closed on all four sides this yields three bands: rows 0-3, 5-7, 9-11.
    const g = e.extract(twoLineImage(), { mode: 'trennlinien', tolerance: 3 })
    expect(g.regions).toHaveLength(3)
    expect(g.regions.map((r) => r.marker)).toEqual([1, 2, 3])
    for (const r of g.regions) {
      expect(r.x).toBeGreaterThan(0)
      expect(r.x).toBeLessThan(10)
    }
    expect(g.edges.length).toBeGreaterThan(0)
  })
})
