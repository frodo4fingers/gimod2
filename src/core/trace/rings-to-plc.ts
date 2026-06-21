import { type PLCGraph, addEdge, addNode, addRegion, emptyGraph } from '../plc/graph'
import { type Point, interiorPoint } from '../plc/interior-point'

export function ringsToPlc(rings: ReadonlyArray<ReadonlyArray<Point>>): PLCGraph {
  const g = emptyGraph()
  let marker = 0
  for (const ring of rings) {
    if (ring.length < 3) continue
    marker++
    const ids = ring.map((p) => addNode(g, p.x, p.y))
    for (let i = 0; i < ids.length; i++) {
      addEdge(g, ids[i], ids[(i + 1) % ids.length])
    }
    const ip = interiorPoint(ring)
    addRegion(g, { x: ip.x, y: ip.y, marker, attribute: 0, kind: 'region' })
  }
  return g
}
