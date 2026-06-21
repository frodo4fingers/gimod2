// Shared screen <-> image-pixel mapping. The canvas stack is shown letterboxed via CSS
// object-fit: contain, so a pointer's client coordinates must be undone through that
// letterbox before they mean anything in image space. Every interaction (loupe,
// marker-drag, node-edit, scale-ref) maps through here so the transform lives in one
// place. The target is anything with the canvas' intrinsic size and on-screen rect, so
// the math is unit-testable without a real DOM.

export interface FitTarget {
  width: number // intrinsic (image) width in px
  height: number // intrinsic (image) height in px
  getBoundingClientRect(): { left: number; top: number; width: number; height: number }
}

export interface ContainFit {
  x: number // client-x of the image's top-left corner
  y: number // client-y of the image's top-left corner
  scale: number // client px per image px
}

// The drawn-image rect inside an object-fit: contain element. Null until an image with
// non-zero intrinsic size has been loaded.
export function containFit(target: FitTarget): ContainFit | null {
  if (target.width === 0 || target.height === 0) return null
  const rect = target.getBoundingClientRect()
  const scale = Math.min(rect.width / target.width, rect.height / target.height)
  const x = rect.left + (rect.width - target.width * scale) / 2
  const y = rect.top + (rect.height - target.height * scale) / 2
  return { x, y, scale }
}

// Map client coordinates to image pixels. Returns null when no image is loaded or the
// point falls in the letterbox / outside the image.
export function clientToImage(
  target: FitTarget,
  clientX: number,
  clientY: number,
): { x: number; y: number } | null {
  const c = containFit(target)
  if (!c) return null
  const x = (clientX - c.x) / c.scale
  const y = (clientY - c.y) / c.scale
  if (x < 0 || y < 0 || x >= target.width || y >= target.height) return null
  return { x, y }
}
