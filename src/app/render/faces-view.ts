import type { Face } from '../../core/plc/faces'
import type { PLCRegion } from '../../core/plc/graph'

// Render the reconstructed polygon faces (live-polygon view). Assigned faces fill with
// their region's sampled colour; holes read magenta; faces with no marker stay neutral
// grey. Region markers are drawn on top, and any region flagged by reconstructFaces
// (open boundary / ambiguous) gets a red ring so an unclosed PLC is obvious at a glance.

// A stable, well-spread colour per region so the polygon overview reads as distinct areas
// even on a blank canvas where every sampled pixel is identical (golden-angle hue spacing).
export function regionColor(seed: number): string {
  const hue = ((seed + 1) * 137.508) % 360
  return `hsl(${hue.toFixed(1)}, 62%, 58%)`
}

export interface FacesViewOptions {
  colors: Map<number, string> // regionId -> css fill colour
  issues: Set<number> // region ids reported as open/ambiguous
  hidden?: Set<number> // region ids omitted (UI-only)
  segments?: ReadonlyArray<{ ax: number; ay: number; bx: number; by: number }> // all edges
}

export function drawFacesView(
  canvas: HTMLCanvasElement,
  faces: ReadonlyArray<Face>,
  regions: ReadonlyArray<PLCRegion>,
  width: number,
  height: number,
  opts: FacesViewOptions,
): void {
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, width, height)
  const s = Math.max(1, Math.round(Math.max(width, height) / 400))
  const hidden = opts.hidden ?? new Set<number>()

  for (const f of faces) {
    ctx.beginPath()
    f.ring.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
    ctx.closePath()
    const assigned = f.regionId !== undefined ? opts.colors.get(f.regionId) : undefined
    if (f.kind === 'hole') ctx.fillStyle = 'rgba(255, 0, 200, 0.12)'
    else if (assigned) ctx.fillStyle = assigned
    else ctx.fillStyle = 'rgba(127, 127, 127, 0.18)'
    ctx.fill()
    ctx.lineWidth = s
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)'
    ctx.stroke()
  }

  // Stroke every edge on top so open polylines (which bound no face) are visible too.
  if (opts.segments && opts.segments.length > 0) {
    ctx.lineWidth = s
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)'
    ctx.beginPath()
    for (const e of opts.segments) {
      ctx.moveTo(e.ax, e.ay)
      ctx.lineTo(e.bx, e.by)
    }
    ctx.stroke()
  }

  for (const r of regions) {
    if (r.kind === 'background' || hidden.has(r.id)) continue
    const open = opts.issues.has(r.id)
    ctx.beginPath()
    ctx.arc(r.x, r.y, s * 2.5, 0, Math.PI * 2)
    ctx.fillStyle = r.kind === 'hole' ? 'rgba(255, 0, 200, 0.95)' : 'rgba(255, 200, 0, 0.95)'
    ctx.fill()
    ctx.lineWidth = open ? s * 1.5 : Math.max(1, s / 2)
    ctx.strokeStyle = open ? 'rgba(255, 40, 40, 0.95)' : 'rgba(0, 0, 0, 0.8)'
    ctx.stroke()
  }
}
