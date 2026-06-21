import { type PLCGraph, addEdge, addNode, addRegion, emptyGraph } from '../plc/graph'
import type { Point } from '../plc/interior-point'
import { rdp } from '../skeleton/rdp'

export interface LabelMap {
  labels: Int32Array
  width: number
  height: number
}

// Trace region boundaries directly on the crack lattice (the grid lines *between*
// pixels) of a colour label map, and emit one region marker per 4-connected label
// component. Unlike the seam-mask + skeleton + flood pipeline, lattice boundaries are
// exact and never collide, so a layer pinching to 1 px no longer shatters into a
// ladder of spurious 1-px regions.
export function traceLabelBoundaries(q: LabelMap, tolerance: number): PLCGraph {
  const { labels, width, height } = q
  if (width === 0 || height === 0) return emptyGraph()

  // Out-of-bounds reads as a sentinel label so border regions close into the outer
  // rectangle automatically.
  const at = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= width || y >= height ? -1 : labels[y * width + x]

  // Lattice corners are integer points in [0..width] x [0..height], keyed cy*(W+1)+cx.
  const cw = width + 1
  const cornerKey = (cx: number, cy: number): number => cy * cw + cx

  interface Crack {
    a: number // corner key
    b: number // corner key
  }
  const cracks: Crack[] = []
  const adj = new Map<number, number[]>() // corner key -> crack ids
  const attach = (corner: number, id: number): void => {
    const list = adj.get(corner)
    if (list) list.push(id)
    else adj.set(corner, [id])
  }
  const link = (a: number, b: number): void => {
    const id = cracks.length
    cracks.push({ a, b })
    attach(a, id)
    attach(b, id)
  }

  // Vertical cracks separate horizontal pixel neighbours (x-1,y)|(x,y): the lattice
  // segment runs from corner (x,y) down to (x,y+1).
  for (let y = 0; y < height; y++) {
    for (let x = 0; x <= width; x++) {
      if (at(x - 1, y) !== at(x, y)) link(cornerKey(x, y), cornerKey(x, y + 1))
    }
  }
  // Horizontal cracks separate vertical pixel neighbours (x,y-1)|(x,y): the segment
  // runs from corner (x,y) right to (x+1,y).
  for (let y = 0; y <= height; y++) {
    for (let x = 0; x < width; x++) {
      if (at(x, y - 1) !== at(x, y)) link(cornerKey(x, y), cornerKey(x + 1, y))
    }
  }

  const cx = (key: number): number => key % cw
  const cy = (key: number): number => (key - (key % cw)) / cw
  const pointOf = (key: number): Point => ({ x: cx(key), y: cy(key) })
  const degree = (key: number): number => adj.get(key)?.length ?? 0

  // Walk one arc from `corner` along crack `startId` through degree-2 corners until the
  // next junction (degree != 2). Marks every crack it crosses visited.
  const visited = new Uint8Array(cracks.length)
  const walkArc = (corner: number, startId: number): Point[] => {
    const arc: Point[] = [pointOf(corner)]
    let here = corner
    let edge = startId
    while (true) {
      visited[edge] = 1
      const c = cracks[edge]
      const next = c.a === here ? c.b : c.a
      arc.push(pointOf(next))
      if (degree(next) !== 2) break
      // Degree-2: continue through the other (not yet traversed) incident crack.
      const incident = adj.get(next) as number[]
      const cont = incident.find((e) => e !== edge && !visited[e])
      if (cont === undefined) break // closed back onto the start
      here = next
      edge = cont
    }
    return arc
  }

  const arcs: Point[][] = []
  // Arcs anchored at junctions (corners where >=3 regions meet, or dead ends).
  for (const [corner, incident] of adj) {
    if (incident.length === 2) continue
    for (const id of incident) {
      if (!visited[id]) arcs.push(walkArc(corner, id))
    }
  }
  // Leftover cracks form pure loops (island boundaries with no junction).
  for (let id = 0; id < cracks.length; id++) {
    if (!visited[id]) arcs.push(walkArc(cracks[id].a, id))
  }

  const eps = Math.max(1, tolerance)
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
  for (const arc of arcs) {
    const simplified = rdp(arc, eps)
    for (let i = 1; i < simplified.length; i++) {
      const ia = idOf(simplified[i - 1])
      const ib = idOf(simplified[i])
      if (ia === ib) continue
      const ekey = ia < ib ? `${ia}-${ib}` : `${ib}-${ia}`
      if (edgeKeys.has(ekey)) continue
      edgeKeys.add(ekey)
      addEdge(g, ia, ib)
    }
  }

  let marker = 0
  for (const m of labelComponentMarkers(q)) {
    marker++
    addRegion(g, { x: m.x, y: m.y, marker, attribute: 0, kind: 'region' })
  }
  return g
}

// One marker per 4-connected label component, at the deepest-interior pixel (farthest
// from the component boundary, via multi-source BFS). Robust for concave and 1-px-thin
// components. Marker sits at the cell centre (x+0.5, y+0.5) so 1-px regions stay clear
// of the lattice lines.
function labelComponentMarkers(q: LabelMap): Point[] {
  const { labels, width, height } = q
  const n = width * height
  const comp = new Int32Array(n).fill(-1)
  const stack: number[] = []

  // Distance to the nearest component boundary (4-neighbour with a different label, or
  // the image border). Computed first so flood-fill can pick each component's deepest
  // pixel in one pass.
  const dist = new Int32Array(n).fill(1 << 30)
  const queue: number[] = []
  for (let i = 0; i < n; i++) {
    const x = i % width
    const y = (i - x) / width
    const l = labels[i]
    const border =
      x === 0 ||
      y === 0 ||
      x === width - 1 ||
      y === height - 1 ||
      labels[i - 1] !== l ||
      labels[i + 1] !== l ||
      labels[i - width] !== l ||
      labels[i + width] !== l
    if (border) {
      dist[i] = 0
      queue.push(i)
    }
  }
  for (let head = 0; head < queue.length; head++) {
    const p = queue[head]
    const x = p % width
    const y = (p - x) / width
    const nb = [
      x > 0 ? p - 1 : -1,
      x < width - 1 ? p + 1 : -1,
      y > 0 ? p - width : -1,
      y < height - 1 ? p + width : -1,
    ]
    for (const r of nb) {
      if (r >= 0 && dist[r] > dist[p] + 1) {
        dist[r] = dist[p] + 1
        queue.push(r)
      }
    }
  }

  const markers: Point[] = []
  for (let seed = 0; seed < n; seed++) {
    if (comp[seed] !== -1) continue
    const l = labels[seed]
    comp[seed] = seed
    stack.length = 0
    stack.push(seed)
    let bestIdx = seed
    let bestDist = -1
    while (stack.length > 0) {
      const p = stack.pop() as number
      if (dist[p] > bestDist) {
        bestDist = dist[p]
        bestIdx = p
      }
      const x = p % width
      const y = (p - x) / width
      if (x > 0 && comp[p - 1] === -1 && labels[p - 1] === l) {
        comp[p - 1] = seed
        stack.push(p - 1)
      }
      if (x < width - 1 && comp[p + 1] === -1 && labels[p + 1] === l) {
        comp[p + 1] = seed
        stack.push(p + 1)
      }
      if (y > 0 && comp[p - width] === -1 && labels[p - width] === l) {
        comp[p - width] = seed
        stack.push(p - width)
      }
      if (y < height - 1 && comp[p + width] === -1 && labels[p + width] === l) {
        comp[p + width] = seed
        stack.push(p + width)
      }
    }
    markers.push({ x: (bestIdx % width) + 0.5, y: (bestIdx - (bestIdx % width)) / width + 0.5 })
  }
  return markers
}
