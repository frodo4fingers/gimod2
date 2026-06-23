// Magnifier loupe: hover the canvas stack to see the base image, mask and seam
// overlay composited and zoomed at native resolution, so fine divergences between
// the detected seams and the actual colour boundaries are visible. Wheel adjusts
// the zoom factor. The cursor is mapped back through the object-fit: contain
// letterbox to image pixels (shared canvas-coords helper) before sampling.

import { clientToImage } from '../interact/canvas-coords'

interface LoupeEls {
  stack: HTMLElement
  base: HTMLCanvasElement
  overlay: HTMLCanvasElement
  loupe: HTMLCanvasElement
  enabled(): boolean // the loupe is off by default; only show it when toggled on
}

const SIZE = 260 // loupe is SIZE x SIZE device px

export function mountLoupe({ stack, base, overlay, loupe, enabled }: LoupeEls): void {
  loupe.width = SIZE
  loupe.height = SIZE
  const maybeCtx = loupe.getContext('2d')
  if (!maybeCtx) return
  // Bind to a non-nullable type so the narrowing survives into the draw() closure.
  const ctx: CanvasRenderingContext2D = maybeCtx
  let zoom = 8
  let lastEvent: MouseEvent | null = null

  function draw(e: MouseEvent): void {
    if (!enabled()) {
      loupe.classList.remove('visible')
      return
    }
    const p = clientToImage(base, e.clientX, e.clientY)
    if (!p) {
      loupe.classList.remove('visible')
      return
    }
    const ix = p.x
    const iy = p.y
    const span = SIZE / zoom // image px sampled across the loupe
    const sx = ix - span / 2
    const sy = iy - span / 2
    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, SIZE, SIZE)
    ctx.drawImage(base, sx, sy, span, span, 0, 0, SIZE, SIZE)
    ctx.drawImage(overlay, sx, sy, span, span, 0, 0, SIZE, SIZE)
    // crosshair on the sampled pixel
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(SIZE / 2, 0)
    ctx.lineTo(SIZE / 2, SIZE)
    ctx.moveTo(0, SIZE / 2)
    ctx.lineTo(SIZE, SIZE / 2)
    ctx.stroke()

    // place the loupe near the cursor, flipped to stay on screen
    const pad = 24
    let lx = e.clientX + pad
    let ly = e.clientY + pad
    if (lx + SIZE > window.innerWidth) lx = e.clientX - pad - SIZE
    if (ly + SIZE > window.innerHeight) ly = e.clientY - pad - SIZE
    loupe.style.left = `${lx}px`
    loupe.style.top = `${ly}px`
    loupe.classList.add('visible')
  }

  stack.addEventListener('mousemove', (e) => {
    lastEvent = e
    draw(e)
  })
  stack.addEventListener('mouseleave', () => loupe.classList.remove('visible'))
  stack.addEventListener(
    'wheel',
    (e) => {
      if (!loupe.classList.contains('visible') && !lastEvent) return
      e.preventDefault()
      zoom = Math.min(32, Math.max(2, zoom * (e.deltaY < 0 ? 1.25 : 0.8)))
      if (lastEvent) draw(lastEvent)
    },
    { passive: false },
  )
}
