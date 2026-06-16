import { describe, expect, it } from 'vitest'
import type { BinaryImage } from '../../../src/core/image/threshold'
import { buildSkeletonGraph } from '../../../src/core/skeleton/graph'

function bin(width: number, height: number, pixels: number[]): BinaryImage {
  return { data: new Uint8Array(pixels), width, height }
}

describe('buildSkeletonGraph', () => {
  it('a straight horizontal line is one polyline between two endpoints', () => {
    const g = buildSkeletonGraph(bin(4, 1, [1, 1, 1, 1]))
    expect(g.nodes).toHaveLength(2)
    expect(g.polylines).toHaveLength(1)
    expect(g.polylines[0]).toHaveLength(4)
  })

  it('covers every foreground pixel; every polyline starts and ends at a node', () => {
    // 8-connectivity makes a tight T-junction a cluster, so we assert robust
    // invariants rather than exact topology.
    const g = buildSkeletonGraph(bin(3, 3, [1, 1, 1, 0, 1, 0, 0, 1, 0]))
    const nodeSet = new Set(g.nodes.map((n) => `${n.x},${n.y}`))
    const covered = new Set<string>()
    for (const pl of g.polylines) for (const p of pl) covered.add(`${p.x},${p.y}`)
    expect([...covered].sort()).toEqual(['0,0', '1,0', '1,1', '1,2', '2,0'].sort())
    for (const pl of g.polylines) {
      expect(nodeSet.has(`${pl[0].x},${pl[0].y}`)).toBe(true)
      expect(nodeSet.has(`${pl[pl.length - 1].x},${pl[pl.length - 1].y}`)).toBe(true)
    }
  })
})
