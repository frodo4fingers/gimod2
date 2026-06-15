import type { PLCGraph } from '../plc/graph'

export interface PolyOptions {
  height: number // source image height in px, for the y-flip
  scale?: number // px → unit (e.g. metres); default 1
  flipY?: boolean // default true
}

export function writePoly(g: PLCGraph, opts: PolyOptions): string {
  const scale = opts.scale ?? 1
  const flipY = opts.flipY ?? true
  const tx = (x: number): number => x * scale
  const ty = (y: number): number => (flipY ? opts.height - y : y) * scale

  const holePts = [...g.holes, ...g.regions.filter((r) => r.kind === 'hole')]
  const regions = g.regions.filter((r) => r.kind === 'region')
  const hasEdgeMarker = g.edges.some((e) => e.marker !== undefined)

  const lines: string[] = []
  // nodes: <#nodes> <dim=2> <#attrs=0> <#boundary markers=0>
  lines.push(`${g.nodes.length} 2 0 0`)
  for (const n of g.nodes) lines.push(`${n.id} ${tx(n.x)} ${ty(n.y)}`)
  // segments: <#segments> <#boundary markers>
  lines.push(`${g.edges.length} ${hasEdgeMarker ? 1 : 0}`)
  for (const e of g.edges) {
    lines.push(
      hasEdgeMarker ? `${e.id} ${e.n1} ${e.n2} ${e.marker ?? 0}` : `${e.id} ${e.n1} ${e.n2}`,
    )
  }
  // holes: <#holes> then <id> <x> <y>
  lines.push(`${holePts.length}`)
  holePts.forEach((h, i) => lines.push(`${i} ${tx(h.x)} ${ty(h.y)}`))
  // regions: <#regions> then <id> <x> <y> <marker> <maxArea>
  lines.push(`${regions.length}`)
  regions.forEach((r, i) => lines.push(`${i} ${tx(r.x)} ${ty(r.y)} ${r.marker} ${r.attribute}`))

  return `${lines.join('\n')}\n`
}
