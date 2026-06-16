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

  // edges
  ctx.lineWidth = 1
  ctx.strokeStyle = 'rgba(0, 200, 255, 0.9)'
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
  ctx.fillStyle = 'rgba(0, 200, 255, 0.9)'
  for (const n of graph.nodes) ctx.fillRect(n.x - 1, n.y - 1, 2, 2)

  // region markers
  ctx.fillStyle = 'rgba(255, 200, 0, 0.95)'
  for (const r of graph.regions) {
    if (r.kind !== 'region') continue
    ctx.beginPath()
    ctx.arc(r.x, r.y, 3, 0, Math.PI * 2)
    ctx.fill()
  }
}
