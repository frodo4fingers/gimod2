import { clientToImage } from './canvas-coords'

// Draw a reference segment to set the px -> real-unit scale. While enabled, pointerdown
// drops the first point, pointermove rubber-bands the second (reported via onPreview so
// the overlay can draw it), and pointerup measures the segment and hands its endpoints to
// onMeasure (which prompts for the real length and computes the scale). All coordinates
// are image pixels via the shared coord map.

export interface Pt {
  x: number
  y: number
}

export interface ScaleRefDeps {
  base: HTMLCanvasElement
  enabled(): boolean
  onPreview(a: Pt | null, b: Pt | null): void
  onMeasure(a: Pt, b: Pt): void
}

export function mountScaleRef(stack: HTMLElement, deps: ScaleRefDeps): void {
  let a: Pt | null = null

  stack.addEventListener('pointerdown', (e) => {
    if (!deps.enabled()) return
    const p = clientToImage(deps.base, e.clientX, e.clientY)
    if (!p) return
    a = p
    deps.onPreview(a, a)
    stack.setPointerCapture(e.pointerId)
  })

  stack.addEventListener('pointermove', (e) => {
    if (!deps.enabled() || !a) return
    const p = clientToImage(deps.base, e.clientX, e.clientY)
    if (p) deps.onPreview(a, p)
  })

  const finish = (e: PointerEvent): void => {
    if (!a) return
    const start = a
    a = null
    if (stack.hasPointerCapture(e.pointerId)) stack.releasePointerCapture(e.pointerId)
    deps.onPreview(null, null)
    const end = clientToImage(deps.base, e.clientX, e.clientY)
    if (end && (end.x !== start.x || end.y !== start.y)) deps.onMeasure(start, end)
  }
  stack.addEventListener('pointerup', finish)
  stack.addEventListener('pointercancel', finish)
}
