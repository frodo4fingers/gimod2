import { clientToImage } from './canvas-coords'

// Drag a whole connected object (a drawn shape and anything snapped to it). Pointerdown on
// any part of a shape grabs its connected component; pointermove translates all of it live;
// pointerup ends. Active only in interactMode 'move'. Main owns the graph knowledge (which
// nodes form the component, which markers ride along) behind the hit/grab/drag callbacks.

interface Pt {
  x: number
  y: number
}

export interface ObjectMoveDeps {
  base: HTMLCanvasElement
  enabled(): boolean // interactMode === 'move'
  hit(p: Pt): number | null // seed node id under the pointer, or null
  onGrab(seed: number, at: Pt): void
  onDrag(at: Pt): void
  onRelease(): void
  onEmpty(): void // pointerdown that missed every shape (clears the selection)
}

export function mountObjectMove(stack: HTMLElement, deps: ObjectMoveDeps): void {
  let grabbed = false

  stack.addEventListener('pointerdown', (e) => {
    if (!deps.enabled()) return
    const p = clientToImage(deps.base, e.clientX, e.clientY)
    if (!p) return
    const seed = deps.hit(p)
    if (seed === null) {
      deps.onEmpty()
      return
    }
    grabbed = true
    deps.onGrab(seed, p)
    stack.setPointerCapture(e.pointerId)
  })

  stack.addEventListener('pointermove', (e) => {
    if (!grabbed) return
    const p = clientToImage(deps.base, e.clientX, e.clientY)
    if (!p) return
    deps.onDrag(p)
  })

  const finish = (e: PointerEvent): void => {
    if (!grabbed) return
    grabbed = false
    if (stack.hasPointerCapture(e.pointerId)) stack.releasePointerCapture(e.pointerId)
    deps.onRelease()
  }
  stack.addEventListener('pointerup', finish)
  stack.addEventListener('pointercancel', finish)
}
