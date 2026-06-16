import { describe, expect, it } from 'vitest'
import { AlgorithmicEngine } from '../../../src/core/engine/algorithmic'
import type { BinaryImage } from '../../../src/core/image/threshold'

function bin(width: number, height: number, pixels: number[]): BinaryImage {
  return { data: new Uint8Array(pixels), width, height }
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
    // 5x1: blob A = {0,1}, gap, blob B = {3,4}
    const g = e.extract(bin(5, 1, [1, 1, 0, 1, 1]), { mode: 'material', tolerance: 3 })
    expect(g.regions).toHaveLength(2)
    expect(g.regions.map((r) => r.marker)).toEqual([1, 2])
  })

  it('trennlinien still returns empty (Milestone 3)', () => {
    const e = new AlgorithmicEngine()
    const g = e.extract(bin(5, 1, [1, 1, 0, 1, 1]), { mode: 'trennlinien', tolerance: 3 })
    expect(g).toEqual({ nodes: [], edges: [], regions: [], holes: [] })
  })
})
