import { clientToImage } from './canvas-coords'

// Manual node/edge editing on the canvas (active only in interactMode 'node'). Gestures:
//   - pointerdown near a node            -> select it and drag (move live)
//   - shift + pointerdown on another node -> connect it to the selected node (no drag)
//   - pointerdown on an edge (not a node) -> split the edge there and drag the new node
//   - pointerdown on empty space          -> clear the node selection
// Deleting the selected node is a keyboard action wired in main.ts. All coordinates are
// mapped to image pixels through the shared canvas-coords letterbox transform.

export interface EditNode {
  id: number
  x: number
  y: number
}

export interface EditEdge {
  id: number
  ax: number
  ay: number
  bx: number
  by: number
}

export interface NodeEditDeps {
  base: HTMLCanvasElement
  enabled(): boolean // true only while interactMode === 'node'
  nodes(): EditNode[]
  edges(): EditEdge[]
  selection(): number | null // currently selected node id (the shift-connect source)
  hitRadius(): number // pick radius in image px
  onSelect(id: number | null): void
  onMove(id: number, x: number, y: number): void
  onSplit(edgeId: number, x: number, y: number): number | null // returns the new node id to drag
  onConnect(a: number, b: number): void
  onEnd?(): void
}

// Closest point on segment AB to P, with its squared distance to P.
function projectToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): { x: number; y: number; d2: number } {
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2))
  const x = ax + t * dx
  const y = ay + t * dy
  return { x, y, d2: (px - x) ** 2 + (py - y) ** 2 }
}

export function mountNodeEdit(stack: HTMLElement, deps: NodeEditDeps): void {
  let dragId: number | null = null

  function nearestNode(px: number, py: number): number | null {
    const r = deps.hitRadius()
    let best: number | null = null
    let bestD = r * r
    for (const n of deps.nodes()) {
      const d = (n.x - px) ** 2 + (n.y - py) ** 2
      if (d <= bestD) {
        bestD = d
        best = n.id
      }
    }
    return best
  }

  function nearestEdge(px: number, py: number): { id: number; x: number; y: number } | null {
    const r = deps.hitRadius()
    let best: { id: number; x: number; y: number } | null = null
    let bestD = r * r
    for (const e of deps.edges()) {
      const p = projectToSegment(px, py, e.ax, e.ay, e.bx, e.by)
      if (p.d2 <= bestD) {
        bestD = p.d2
        best = { id: e.id, x: p.x, y: p.y }
      }
    }
    return best
  }

  stack.addEventListener('pointerdown', (e) => {
    if (!deps.enabled()) return
    const p = clientToImage(deps.base, e.clientX, e.clientY)
    if (!p) {
      deps.onSelect(null)
      return
    }
    const node = nearestNode(p.x, p.y)
    if (node !== null) {
      const sel = deps.selection()
      if (e.shiftKey && sel !== null && sel !== node) {
        deps.onConnect(sel, node)
        return
      }
      dragId = node
      deps.onSelect(node)
      stack.setPointerCapture(e.pointerId)
      return
    }
    const edge = nearestEdge(p.x, p.y)
    if (edge) {
      const newId = deps.onSplit(edge.id, edge.x, edge.y)
      if (newId !== null) {
        dragId = newId
        deps.onSelect(newId)
        stack.setPointerCapture(e.pointerId)
      }
      return
    }
    deps.onSelect(null)
  })

  stack.addEventListener('pointermove', (e) => {
    if (dragId === null) return
    const p = clientToImage(deps.base, e.clientX, e.clientY)
    if (!p) return
    deps.onMove(dragId, p.x, p.y)
  })

  const finish = (e: PointerEvent): void => {
    if (dragId === null) return
    dragId = null
    if (stack.hasPointerCapture(e.pointerId)) stack.releasePointerCapture(e.pointerId)
    deps.onEnd?.()
  }
  stack.addEventListener('pointerup', finish)
  stack.addEventListener('pointercancel', finish)
}
