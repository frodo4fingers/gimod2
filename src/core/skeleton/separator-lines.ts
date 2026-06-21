import type { BinaryImage } from '../image/threshold'
import { type PLCGraph, addEdge, addNode, addRegion, emptyGraph } from '../plc/graph'
import type { Point } from '../plc/interior-point'
import { type Segment, facesToMarkers } from './faces'
import { buildSkeletonGraph } from './graph'
import { rdp } from './rdp'
import { snapLooseEnds } from './snap'
import { skeletonize } from './zhang-suen'

// Geological separator-line pipeline (SPEC §3): skeleton → graph → simplify → snap
// → frame → flood faces. Regions are the layers between the lines and share edges,
// because each separator segment is emitted exactly once over the global node set.
export function extractSeparatorLines(image: BinaryImage, tolerance: number): PLCGraph {
  const { width, height } = image
  const skel = skeletonize(image)
  const { polylines } = buildSkeletonGraph(skel)
  if (polylines.length === 0) return emptyGraph()

  const eps = Math.max(1, tolerance)
  const simplified = polylines.map((pl) => rdp(pl, eps))
  const snapped = snapLooseEnds(simplified, width, height, tolerance)

  // Outer frame: all four sides. In a filled color map every region is a real
  // layer, so the frame seals the outermost layers against the image border
  // instead of letting them leak out and be dropped.
  const frame: Point[][] = [
    [
      { x: 0, y: 0 },
      { x: 0, y: height - 1 },
    ],
    [
      { x: width - 1, y: 0 },
      { x: width - 1, y: height - 1 },
    ],
    [
      { x: 0, y: height - 1 },
      { x: width - 1, y: height - 1 },
    ],
    [
      { x: 0, y: 0 },
      { x: width - 1, y: 0 },
    ],
  ]
  const allLines = [...snapped, ...frame]

  const g = emptyGraph()
  const nodeId = new Map<string, number>()
  const idOf = (p: Point): number => {
    const key = `${p.x},${p.y}`
    let id = nodeId.get(key)
    if (id === undefined) {
      id = addNode(g, p.x, p.y)
      nodeId.set(key, id)
    }
    return id
  }
  const edgeKeys = new Set<string>()
  const segments: Segment[] = []
  for (const line of allLines) {
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1]
      const b = line[i]
      segments.push({ a, b }) // duplicates are harmless for rasterization
      const ia = idOf(a)
      const ib = idOf(b)
      if (ia === ib) continue
      const ekey = ia < ib ? `${ia}-${ib}` : `${ib}-${ia}`
      if (edgeKeys.has(ekey)) continue
      edgeKeys.add(ekey)
      addEdge(g, ia, ib)
    }
  }

  let marker = 0
  for (const m of facesToMarkers(segments, width, height)) {
    marker++
    addRegion(g, { x: m.x, y: m.y, marker, attribute: 0, kind: 'region' })
  }
  return g
}
