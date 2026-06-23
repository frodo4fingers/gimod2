import type { PLCGraph } from '../../core/plc/graph'

export interface OverlayOptions {
  hidden?: Set<number> // region ids to omit
  selection?: number | null // region id to highlight
  hover?: number | null // region id under the sidebar cursor, lit up brighter
  nodeSelection?: number | null // node id to highlight (node-edit mode)
  scaleSeg?: { a: { x: number; y: number }; b: { x: number; y: number } } | null // scale ref preview
  connectSeg?: { a: { x: number; y: number }; b: { x: number; y: number } } | null // connect-edge rubber-band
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
  const hover = opts.hover ?? null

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

  // nodes — small cyan squares; the node-edit selection gets an enlarged white-ringed dot.
  const nodeSelection = opts.nodeSelection ?? null
  ctx.fillStyle = 'rgba(0, 200, 255, 0.95)'
  const d = s * 2
  for (const n of graph.nodes) {
    if (n.id === nodeSelection) continue
    ctx.fillRect(n.x - d / 2, n.y - d / 2, d, d)
  }
  if (nodeSelection !== null) {
    const sel = graph.nodes[nodeSelection]
    if (sel) {
      ctx.beginPath()
      ctx.arc(sel.x, sel.y, s * 3, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(0, 200, 255, 0.95)'
      ctx.fill()
      ctx.lineWidth = s
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)'
      ctx.stroke()
    }
  }

  // region markers — filled disc with dark outline so they read on any colour. Holes
  // read magenta; the selected region is enlarged with a white ring. Hidden regions and
  // background (no marker exported) are skipped.
  for (const r of graph.regions) {
    if (r.kind === 'background' || hidden.has(r.id)) continue
    // Both the selected region and the one hovered in the sidebar list are lit up:
    // enlarged with a white ring so the eye jumps straight to it.
    const emph = r.id === selection || r.id === hover
    ctx.beginPath()
    ctx.arc(r.x, r.y, s * (emph ? 3.5 : 2.5), 0, Math.PI * 2)
    ctx.fillStyle = r.kind === 'hole' ? 'rgba(255, 0, 200, 0.95)' : 'rgba(255, 200, 0, 0.95)'
    ctx.fill()
    ctx.lineWidth = emph ? s : Math.max(1, s / 2)
    ctx.strokeStyle = emph ? 'rgba(255, 255, 255, 0.95)' : 'rgba(0, 0, 0, 0.8)'
    ctx.stroke()
  }

  // Connect-edge rubber-band (node-edit shift-drag): a dashed cyan line from the source
  // node to the cursor, so it reads as the edge-to-be against the solid existing edges.
  const con = opts.connectSeg
  if (con) {
    ctx.save()
    ctx.lineWidth = s
    ctx.setLineDash([s * 3, s * 2])
    ctx.strokeStyle = 'rgba(0, 200, 255, 0.95)'
    ctx.beginPath()
    ctx.moveTo(con.a.x, con.a.y)
    ctx.lineTo(con.b.x, con.b.y)
    ctx.stroke()
    ctx.restore()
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
