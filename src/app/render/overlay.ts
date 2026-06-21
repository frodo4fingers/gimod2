import type { PLCGraph } from '../../core/plc/graph'

export interface OverlayOptions {
  hidden?: Set<number> // region ids to omit
  selection?: number | null // region id to highlight
  scaleSeg?: { a: { x: number; y: number }; b: { x: number; y: number } } | null // scale ref preview
}

export function drawOverlay(
  canvas: HTMLCanvasElement,
  graph: PLCGraph,
  width: number,
  height: number,
  opts: OverlayOptions = {},
): void {
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, width, height)
  const hidden = opts.hidden ?? new Set<number>()
  const selection = opts.selection ?? null

  // Scale overlay strokes to the image size so they stay visible when the
  // canvas is shrunk to fit the stage (a 1px line on a 1200px canvas vanishes).
  const s = Math.max(1, Math.round(Math.max(width, height) / 400))

  // edges
  ctx.lineWidth = s
  ctx.strokeStyle = 'rgba(0, 200, 255, 0.95)'
  ctx.beginPath()
  for (const e of graph.edges) {
    const a = graph.nodes[e.n1]
    const b = graph.nodes[e.n2]
    if (!a || !b) continue
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
  }
  ctx.stroke()

  // nodes
  ctx.fillStyle = 'rgba(0, 200, 255, 0.95)'
  const d = s * 2
  for (const n of graph.nodes) ctx.fillRect(n.x - d / 2, n.y - d / 2, d, d)

  // region markers — filled disc with dark outline so they read on any colour. Holes
  // read magenta; the selected region is enlarged with a white ring. Hidden regions and
  // background (no marker exported) are skipped.
  for (const r of graph.regions) {
    if (r.kind === 'background' || hidden.has(r.id)) continue
    const selected = r.id === selection
    ctx.beginPath()
    ctx.arc(r.x, r.y, s * (selected ? 3.5 : 2.5), 0, Math.PI * 2)
    ctx.fillStyle = r.kind === 'hole' ? 'rgba(255, 0, 200, 0.95)' : 'rgba(255, 200, 0, 0.95)'
    ctx.fill()
    ctx.lineWidth = selected ? s : Math.max(1, s / 2)
    ctx.strokeStyle = selected ? 'rgba(255, 255, 255, 0.95)' : 'rgba(0, 0, 0, 0.8)'
    ctx.stroke()
  }

  // Scale reference segment (while the user is dragging it out).
  const seg = opts.scaleSeg
  if (seg) {
    ctx.lineWidth = s
    ctx.strokeStyle = 'rgba(0, 255, 120, 0.95)'
    ctx.beginPath()
    ctx.moveTo(seg.a.x, seg.a.y)
    ctx.lineTo(seg.b.x, seg.b.y)
    ctx.stroke()
    ctx.fillStyle = 'rgba(0, 255, 120, 0.95)'
    for (const p of [seg.a, seg.b]) ctx.fillRect(p.x - s, p.y - s, s * 2, s * 2)
  }
}
