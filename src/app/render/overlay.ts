import type { PLCGraph } from '../../core/plc/graph'

export interface OverlayOptions {
  hidden?: Set<number> // region ids to omit
  selection?: number | null // region id to highlight
  hover?: number | null // region id under the sidebar cursor, lit up brighter
  nodeSelection?: number | null // node id to highlight (node-edit mode)
  scaleSeg?: { a: { x: number; y: number }; b: { x: number; y: number } } | null // scale ref preview
  connectSeg?: { a: { x: number; y: number }; b: { x: number; y: number } } | null // connect-edge rubber-band
  draw?: {
    ring: ReadonlyArray<{ x: number; y: number }> // vertices placed / derived so far
    cursor: { x: number; y: number } | null // rubber-band tip (polygon in progress)
    closed: boolean // draw the ring closed (rect/circle/freehand) vs open (polygon)
    snap: { x: number; y: number } | null // node/edge the cursor is bound to
  } | null
  rulers?: { scale: number; unit: string } | null // rulers along the top and left edges
  moveSel?: ReadonlySet<number> | null // node ids of the selected object (move mode)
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

  // Selected object (move mode): its edges drawn heavy white so the whole shape reads as
  // one selected unit before a move or a delete.
  const ms = opts.moveSel
  if (ms && ms.size > 0) {
    ctx.save()
    ctx.lineWidth = s * 1.8
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)'
    ctx.beginPath()
    for (const e of graph.edges) {
      if (!ms.has(e.n1) || !ms.has(e.n2)) continue
      const a = graph.nodes[e.n1]
      const b = graph.nodes[e.n2]
      if (!a || !b) continue
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
    }
    ctx.stroke()
    ctx.restore()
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

  // In-progress drawn shape (draw mode): dashed cyan ring + vertex dots + snap highlight.
  const dr = opts.draw
  if (dr && (dr.ring.length > 0 || dr.cursor)) {
    ctx.save()
    ctx.lineWidth = s
    ctx.setLineDash([s * 3, s * 2])
    ctx.strokeStyle = 'rgba(0, 200, 255, 0.95)'
    ctx.beginPath()
    if (dr.ring.length > 0) {
      ctx.moveTo(dr.ring[0].x, dr.ring[0].y)
      for (let i = 1; i < dr.ring.length; i++) ctx.lineTo(dr.ring[i].x, dr.ring[i].y)
      if (dr.cursor) ctx.lineTo(dr.cursor.x, dr.cursor.y)
      if (dr.closed) ctx.closePath()
    } else if (dr.cursor) {
      ctx.moveTo(dr.cursor.x, dr.cursor.y)
    }
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = 'rgba(0, 200, 255, 0.95)'
    const hd = s * 2
    for (const v of dr.ring) ctx.fillRect(v.x - hd / 2, v.y - hd / 2, hd, hd)
    if (dr.snap) {
      ctx.beginPath()
      ctx.arc(dr.snap.x, dr.snap.y, s * 3, 0, Math.PI * 2)
      ctx.lineWidth = s
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)'
      ctx.stroke()
    }
    ctx.restore()
  }

  if (opts.rulers) drawRulers(ctx, width, height, s, opts.rulers.scale, opts.rulers.unit)
}

// Round a raw spacing up to the nearest 1/2/5 × 10ⁿ so ruler labels land on tidy values.
function niceStep(raw: number): number {
  const pow = 10 ** Math.floor(Math.log10(Math.max(raw, 1e-6)))
  const n = raw / pow
  const mult = n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10
  return mult * pow
}

// Rulers along the top (x) and left (y) edges, drawn in image space so they scale with the
// canvas. Labels are in export units (image px × scale), stepped to round values.
function drawRulers(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  s: number,
  scale: number,
  unit: string,
): void {
  const band = s * 10
  const font = s * 5
  ctx.save()
  ctx.fillStyle = 'rgba(18, 24, 32, 0.75)'
  ctx.fillRect(0, 0, width, band)
  ctx.fillRect(0, 0, band, height)
  ctx.fillStyle = 'rgba(224, 230, 240, 0.92)'
  ctx.strokeStyle = 'rgba(224, 230, 240, 0.5)'
  ctx.lineWidth = Math.max(1, s / 2)
  ctx.font = `${font}px ui-monospace, monospace`
  const stepUnits = niceStep((Math.max(width, height) * scale) / 10)
  const stepPx = Math.max(1, stepUnits / scale)
  const label = (v: number): string => (Number.isInteger(v) ? String(v) : v.toFixed(1))
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  for (let x = stepPx; x <= width; x += stepPx) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, band)
    ctx.stroke()
    ctx.fillText(label(x * scale), x + s * 0.6, s * 0.6)
  }
  ctx.textBaseline = 'middle'
  for (let y = stepPx; y <= height; y += stepPx) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(band, y)
    ctx.stroke()
    ctx.save()
    ctx.translate(band * 0.62, y)
    ctx.rotate(-Math.PI / 2)
    ctx.fillText(label(y * scale), s * 0.6, 0)
    ctx.restore()
  }
  // Unit label in the corner where the two rulers meet.
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText(unit, s * 0.8, s * 0.8)
  ctx.restore()
}
