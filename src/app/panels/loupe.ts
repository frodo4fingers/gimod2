// Magnifier loupe: hover the canvas stack to see the base image, mask and seam
// overlay composited and zoomed at native resolution, so fine divergences between
// the detected seams and the actual colour boundaries are visible. Wheel adjusts
// the zoom factor. The stack is shown with object-fit: contain, so the cursor is
// mapped back through the letterbox to image pixels before sampling.

interface LoupeEls {
  stack: HTMLElement
  base: HTMLCanvasElement
  overlay: HTMLCanvasElement
  loupe: HTMLCanvasElement
}

const SIZE = 260 // loupe is SIZE x SIZE device px

export function mountLoupe({ stack, base, overlay, loupe }: LoupeEls): void {
  loupe.width = SIZE
  loupe.height = SIZE
  const maybeCtx = loupe.getContext('2d')
  if (!maybeCtx) return
  // Bind to a non-nullable type so the narrowing survives into the draw() closure.
  const ctx: CanvasRenderingContext2D = maybeCtx
  let zoom = 8
  let lastEvent: MouseEvent | null = null

  // The drawn image rect inside an object-fit: contain element, plus the px-per-
  // image-pixel scale. Returns null when no image has been loaded yet.
  function contain(): { x: number; y: number; scale: number; rect: DOMRect } | null {
    if (base.width === 0 || base.height === 0) return null
    const rect = base.getBoundingClientRect()
    const scale = Math.min(rect.width / base.width, rect.height / base.height)
    const x = rect.left + (rect.width - base.width * scale) / 2
    const y = rect.top + (rect.height - base.height * scale) / 2
    return { x, y, scale, rect }
  }

  function draw(e: MouseEvent): void {
    const c = contain()
    if (!c) {
      loupe.classList.remove('visible')
      return
    }
    const ix = (e.clientX - c.x) / c.scale
    const iy = (e.clientY - c.y) / c.scale
    if (ix < 0 || iy < 0 || ix >= base.width || iy >= base.height) {
      loupe.classList.remove('visible')
      return
    }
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
