import type { DrawVertex } from '../../core/plc/authoring'
import { projectToSegment } from '../../core/plc/interior-point'
import { clientToImage } from './canvas-coords'

export type DrawTool = 'polygon' | 'polyline' | 'freehand' | 'rect' | 'circle'

interface Pt {
  x: number
  y: number
}

export interface DrawPreview {
  ring: Pt[]
  cursor: Pt | null
  closed: boolean
  snap: Pt | null
}

export interface DrawCommit {
  closed: boolean // true -> closed region (addPolygon); false -> open polyline (addPolyline)
  snapTol: number // 0 disables snapping so freehand keeps every drawn point
}

export interface DrawDeps {
  base: HTMLCanvasElement
  enabled(): boolean // interactMode === 'draw'
  tool(): DrawTool
  circleSegments(): number
  nodes(): ReadonlyArray<{ id: number; x: number; y: number }>
  edges(): ReadonlyArray<{ id: number; ax: number; ay: number; bx: number; by: number }>
  hitRadius(): number
  onPreview(p: DrawPreview | null): void
  onCommit(verts: DrawVertex[], opts: DrawCommit): void
}

// Resolve (x,y) to the nearest existing node (carrying its id) or edge point within the
// hit radius, else to itself. `display` is where the preview draws the point; `snapped`
// says whether it actually bound to existing geometry (for the snap highlight).
function snapVertex(
  deps: DrawDeps,
  x: number,
  y: number,
): DrawVertex & { display: Pt; snapped: boolean } {
  const r = deps.hitRadius()
  let bestNode: { id: number; x: number; y: number } | null = null
  let bestD = r * r
  for (const n of deps.nodes()) {
    const d = (n.x - x) ** 2 + (n.y - y) ** 2
    if (d <= bestD) {
      bestD = d
      bestNode = n
    }
  }
  if (bestNode) {
    return { x: bestNode.x, y: bestNode.y, nodeId: bestNode.id, display: bestNode, snapped: true }
  }
  let bestEdge: Pt | null = null
  bestD = r * r
  for (const e of deps.edges()) {
    const pr = projectToSegment(x, y, e.ax, e.ay, e.bx, e.by)
    if (pr.d2 <= bestD) {
      bestD = pr.d2
      bestEdge = { x: pr.x, y: pr.y }
    }
  }
  if (bestEdge) return { x: bestEdge.x, y: bestEdge.y, display: bestEdge, snapped: true }
  return { x, y, display: { x, y }, snapped: false }
}

function rectRing(a: Pt, b: Pt): Pt[] {
  return [
    { x: a.x, y: a.y },
    { x: b.x, y: a.y },
    { x: b.x, y: b.y },
    { x: a.x, y: b.y },
  ]
}

function circleRing(center: Pt, edge: Pt, segments: number): Pt[] {
  const n = Math.max(3, Math.round(segments))
  const rad = Math.hypot(edge.x - center.x, edge.y - center.y)
  const ring: Pt[] = []
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2
    ring.push({ x: center.x + Math.cos(t) * rad, y: center.y + Math.sin(t) * rad })
  }
  return ring
}

// Drop consecutive samples closer than 1px: removes noise and zero-length segments without
// changing the drawn shape. Freehand is otherwise kept verbatim — no simplification.
function dedupe(points: Pt[]): Pt[] {
  const out: Pt[] = []
  for (const p of points) {
    const last = out[out.length - 1]
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= 1) out.push(p)
  }
  return out
}

export function mountDraw(stack: HTMLElement, deps: DrawDeps): void {
  // Click tools (polygon/polyline): vertices accumulated between clicks.
  let poly: DrawVertex[] = []
  let polyDisplay: Pt[] = []
  // Drag tools (freehand/rect/circle): the pressed-down anchor and live points.
  let dragging = false
  let anchor: Pt | null = null
  let freehand: Pt[] = []

  const isClickTool = (t: DrawTool): boolean => t === 'polygon' || t === 'polyline'

  const resetPoly = (): void => {
    poly = []
    polyDisplay = []
    deps.onPreview(null)
  }

  // Commit the click buffer: polygon -> closed region (>=3), polyline -> open chain (>=2).
  const commitPoly = (): void => {
    const closed = deps.tool() === 'polygon'
    const min = closed ? 3 : 2
    if (poly.length >= min) deps.onCommit(poly, { closed, snapTol: deps.hitRadius() })
    resetPoly()
  }

  const toImg = (e: PointerEvent): Pt | null => clientToImage(deps.base, e.clientX, e.clientY)

  stack.addEventListener('pointerdown', (e) => {
    if (!deps.enabled()) return
    const p = toImg(e)
    if (!p) return
    const tool = deps.tool()
    if (isClickTool(tool)) {
      const sv = snapVertex(deps, p.x, p.y)
      // Polygon closes on a click near its first vertex; polyline never auto-closes.
      if (tool === 'polygon' && polyDisplay.length >= 3) {
        const first = polyDisplay[0]
        const r = deps.hitRadius()
        if ((first.x - sv.display.x) ** 2 + (first.y - sv.display.y) ** 2 <= r * r) {
          commitPoly()
          return
        }
      }
      poly.push({ x: sv.x, y: sv.y, nodeId: sv.nodeId })
      polyDisplay.push(sv.display)
      deps.onPreview({
        ring: [...polyDisplay],
        cursor: null,
        closed: false,
        snap: sv.snapped ? sv.display : null,
      })
      return
    }
    dragging = true
    anchor = p
    freehand = [p]
    stack.setPointerCapture(e.pointerId)
  })

  stack.addEventListener('pointermove', (e) => {
    if (!deps.enabled()) return
    const p = toImg(e)
    if (!p) return
    const tool = deps.tool()
    if (isClickTool(tool)) {
      if (polyDisplay.length === 0) return
      const sv = snapVertex(deps, p.x, p.y)
      deps.onPreview({
        ring: [...polyDisplay],
        cursor: sv.display,
        closed: false,
        snap: sv.snapped ? sv.display : null,
      })
      return
    }
    if (!dragging || !anchor) return
    if (tool === 'freehand') {
      freehand.push(p)
      deps.onPreview({ ring: [...freehand], cursor: null, closed: true, snap: null })
    } else if (tool === 'rect') {
      deps.onPreview({ ring: rectRing(anchor, p), cursor: null, closed: true, snap: null })
    } else if (tool === 'circle') {
      const ring = circleRing(anchor, p, deps.circleSegments())
      deps.onPreview({ ring, cursor: null, closed: true, snap: null })
    }
  })

  const finish = (e: PointerEvent): void => {
    if (!deps.enabled()) return
    const tool = deps.tool()
    if (isClickTool(tool)) return // click tools commit on click / Enter / double-click
    if (!dragging || !anchor) return
    const p = toImg(e) ?? anchor
    dragging = false
    if (stack.hasPointerCapture(e.pointerId)) stack.releasePointerCapture(e.pointerId)
    if (tool === 'freehand') {
      const verts = dedupe(freehand).map((v) => ({ x: v.x, y: v.y })) // kept verbatim
      anchor = null
      freehand = []
      deps.onPreview(null)
      if (verts.length >= 3) deps.onCommit(verts, { closed: true, snapTol: 0 })
      return
    }
    // Ignore a click without a drag for rect/circle (would make a degenerate region).
    if (Math.hypot(p.x - anchor.x, p.y - anchor.y) < 3) {
      anchor = null
      freehand = []
      deps.onPreview(null)
      return
    }
    const ring =
      tool === 'rect' ? rectRing(anchor, p) : circleRing(anchor, p, deps.circleSegments())
    anchor = null
    freehand = []
    deps.onPreview(null)
    const verts = ring.map((v) => {
      const sv = snapVertex(deps, v.x, v.y)
      return { x: sv.x, y: sv.y, nodeId: sv.nodeId }
    })
    if (verts.length >= 3) deps.onCommit(verts, { closed: true, snapTol: deps.hitRadius() })
  }
  stack.addEventListener('pointerup', finish)
  stack.addEventListener('pointercancel', finish)

  stack.addEventListener('dblclick', () => {
    if (!deps.enabled() || !isClickTool(deps.tool())) return
    commitPoly()
  })

  window.addEventListener('keydown', (e) => {
    if (!deps.enabled() || !isClickTool(deps.tool())) return
    if (e.key === 'Enter') {
      e.preventDefault()
      commitPoly()
    } else if (e.key === 'Escape') {
      resetPoly()
    } else if (e.key === 'Backspace') {
      if (poly.length === 0) return
      e.preventDefault()
      poly.pop()
      polyDisplay.pop()
      deps.onPreview(
        poly.length ? { ring: [...polyDisplay], cursor: null, closed: false, snap: null } : null,
      )
    }
  })
}
