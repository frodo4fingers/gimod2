import { describe, expect, it } from 'vitest'
import { type LabelMap, traceLabelBoundaries } from '../../../src/core/trace/label-boundaries'

// Build a label map from rows of digits, e.g. ['00', '11'].
function fromRows(rows: string[]): LabelMap {
  const height = rows.length
  const width = rows[0].length
  const labels = new Int32Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) labels[y * width + x] = Number(rows[y][x])
  }
  return { labels, width, height }
}

describe('traceLabelBoundaries', () => {
  it('emits one marker per horizontal stripe, in the right band', () => {
    const q = fromRows(['0000', '0000', '1111', '1111', '2222', '2222'])
    const g = traceLabelBoundaries(q, 1)
    expect(g.regions).toHaveLength(3)
    const ys = g.regions.map((r) => r.y).sort((a, b) => a - b)
    expect(ys[0]).toBeLessThan(2) // band 0 (rows 0-1)
    expect(ys[1]).toBeGreaterThan(2)
    expect(ys[1]).toBeLessThan(4) // band 1 (rows 2-3)
    expect(ys[2]).toBeGreaterThan(4) // band 2 (rows 4-5)
  })

  it('keeps a 1-px-thin middle layer as its own region (no shatter)', () => {
    const q = fromRows(['0000', '1111', '2222'])
    const g = traceLabelBoundaries(q, 1)
    expect(g.regions).toHaveLength(3)
    // The thin middle band's marker sits inside row 1.
    const mid = g.regions.map((r) => r.y).sort((a, b) => a - b)[1]
    expect(mid).toBeGreaterThan(1)
    expect(mid).toBeLessThan(2)
  })

  it('emits each shared boundary exactly once', () => {
    const q = fromRows(['0011', '0011'])
    const g = traceLabelBoundaries(q, 1)
    expect(g.regions).toHaveLength(2)
    const pairs = g.edges.map((e) => (e.n1 < e.n2 ? `${e.n1}-${e.n2}` : `${e.n2}-${e.n1}`))
    expect(new Set(pairs).size).toBe(pairs.length) // no duplicate edges
    const xs = g.regions.map((r) => r.x).sort((a, b) => a - b)
    expect(xs[0]).toBeLessThan(2) // left region
    expect(xs[1]).toBeGreaterThan(2) // right region
  })

  it('wraps a single uniform region in a closed outer rectangle', () => {
    const q = fromRows(['0000', '0000', '0000'])
    const g = traceLabelBoundaries(q, 1)
    expect(g.regions).toHaveLength(1)
    expect(g.nodes).toHaveLength(4)
    expect(g.edges).toHaveLength(4)
    // Corners span the full image extent on the crack lattice.
    const corners = g.nodes.map((n) => `${n.x},${n.y}`).sort()
    expect(corners).toEqual(['0,0', '0,3', '4,0', '4,3'])
  })
})
