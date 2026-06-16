import type { PLCGraph } from '../../core/plc/graph'

export function drawOverlay(
  canvas: HTMLCanvasElement,
  graph: PLCGraph,
  width: number,
  height: number,
): void {
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, width, height)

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

  // region markers — filled disc with dark outline so they read on any colour
  for (const r of graph.regions) {
    if (r.kind !== 'region') continue
    ctx.beginPath()
    ctx.arc(r.x, r.y, s * 2.5, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(255, 200, 0, 0.95)'
    ctx.fill()
    ctx.lineWidth = Math.max(1, s / 2)
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)'
    ctx.stroke()
  }
}
