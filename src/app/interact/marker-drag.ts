import { clientToImage } from './canvas-coords'

// Drag region markers on the canvas. Pointerdown near a marker selects it and starts a
// potential drag; pointermove relocates it live (in image pixels via the shared coord
// map); pointerup ends. A pointerdown that misses every marker clears the selection.
// Drags that start far from any marker do nothing, leaving room for future pan/zoom.

export interface DragMarker {
  id: number
  x: number
  y: number
}

export interface MarkerDragDeps {
  base: HTMLCanvasElement
  enabled(): boolean // false when another gesture (e.g. scale ref) owns the canvas
  markers(): DragMarker[] // currently pickable markers (visible, non-background)
  hitRadius(): number // pick radius in image px
  onSelect(id: number | null): void
  onMove(id: number, x: number, y: number): void
  onEnd?(id: number): void
}

export function mountMarkerDrag(stack: HTMLElement, deps: MarkerDragDeps): void {
  let dragId: number | null = null

  function nearest(clientX: number, clientY: number): number | null {
    const p = clientToImage(deps.base, clientX, clientY)
    if (!p) return null
    const r = deps.hitRadius()
    let best: number | null = null
    let bestD = r * r
    for (const m of deps.markers()) {
      const dx = m.x - p.x
      const dy = m.y - p.y
      const d = dx * dx + dy * dy
      if (d <= bestD) {
        bestD = d
        best = m.id
      }
    }
    return best
  }

  stack.addEventListener('pointerdown', (e) => {
    if (!deps.enabled()) return
    const id = nearest(e.clientX, e.clientY)
    if (id === null) {
      deps.onSelect(null)
      return
    }
    dragId = id
    deps.onSelect(id)
    stack.setPointerCapture(e.pointerId)
  })

  stack.addEventListener('pointermove', (e) => {
    if (dragId === null) return
    const p = clientToImage(deps.base, e.clientX, e.clientY)
    if (!p) return // ignore moves that leave the image
    deps.onMove(dragId, p.x, p.y)
  })

  const finish = (e: PointerEvent): void => {
    if (dragId === null) return
    const id = dragId
    dragId = null
    if (stack.hasPointerCapture(e.pointerId)) stack.releasePointerCapture(e.pointerId)
    deps.onEnd?.(id)
  }
  stack.addEventListener('pointerup', finish)
  stack.addEventListener('pointercancel', finish)
}
