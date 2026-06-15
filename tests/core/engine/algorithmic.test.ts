import { describe, expect, it } from 'vitest'
import { AlgorithmicEngine } from '../../../src/core/engine/algorithmic'

describe('AlgorithmicEngine', () => {
  it('has a name and a no-op load', async () => {
    const e = new AlgorithmicEngine()
    expect(e.name).toBe('Algorithmisch')
    await expect(e.load()).resolves.toBeUndefined()
  })

  it('extract returns an empty graph for now', () => {
    const e = new AlgorithmicEngine()
    const g = e.extract(
      { data: new Uint8Array(4), width: 2, height: 2 },
      { mode: 'material', tolerance: 3 },
    )
    expect(g).toEqual({ nodes: [], edges: [], regions: [], holes: [] })
  })
})
