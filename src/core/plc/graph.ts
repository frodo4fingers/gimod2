export type RegionKind = 'region' | 'background' | 'hole'

export interface PLCNode {
  id: number
  x: number
  y: number
}
export interface PLCEdge {
  id: number
  n1: number
  n2: number
  marker?: number
}
export interface PLCRegion {
  id: number // stable internal handle for UI editing; not written to .poly
  x: number
  y: number
  marker: number
  attribute: number
  kind: RegionKind
}
export interface PLCHole {
  x: number
  y: number
}
export interface PLCGraph {
  nodes: PLCNode[]
  edges: PLCEdge[]
  regions: PLCRegion[]
  holes: PLCHole[]
}

export function emptyGraph(): PLCGraph {
  return { nodes: [], edges: [], regions: [], holes: [] }
}

export function addNode(g: PLCGraph, x: number, y: number): number {
  const id = g.nodes.length
  g.nodes.push({ id, x, y })
  return id
}

export function addEdge(g: PLCGraph, n1: number, n2: number, marker?: number): number {
  const id = g.edges.length
  g.edges.push({ id, n1, n2, marker })
  return id
}

// Append a region, assigning a stable id (its position at insert time). The id is the
// UI's handle for selection/hide/delete/reclassify and is never written to .poly.
export function addRegion(g: PLCGraph, r: Omit<PLCRegion, 'id'>): number {
  const id = g.regions.length
  g.regions.push({ ...r, id })
  return id
}

export function polygonArea(points: ReadonlyArray<{ x: number; y: number }>): number {
  let s = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    s += a.x * b.y - b.x * a.y
  }
  return Math.abs(s) / 2
}
