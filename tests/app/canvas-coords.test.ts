import { describe, expect, it } from 'vitest'
import { type FitTarget, clientToImage, containFit } from '../../src/app/interact/canvas-coords'

// A canvas whose intrinsic size is width x height, drawn into a rect on screen.
function target(width: number, height: number, rect: FitTarget['getBoundingClientRect']) {
  return { width, height, getBoundingClientRect: rect } as FitTarget
}

describe('canvas-coords', () => {
  it('returns null before an image is loaded (zero intrinsic size)', () => {
    const t = target(0, 0, () => ({ left: 0, top: 0, width: 100, height: 100 }))
    expect(containFit(t)).toBeNull()
    expect(clientToImage(t, 10, 10)).toBeNull()
  })

  it('maps client coords through a horizontal letterbox', () => {
    // 100x100 image inside a 200x100 element: scale 1, image drawn at x=50..150, y=0..100.
    const t = target(100, 100, () => ({ left: 0, top: 0, width: 200, height: 100 }))
    const fit = containFit(t)
    expect(fit).toEqual({ x: 50, y: 0, scale: 1 })
    expect(clientToImage(t, 50, 0)).toEqual({ x: 0, y: 0 })
    expect(clientToImage(t, 100, 40)).toEqual({ x: 50, y: 40 })
    // inside the left letterbox -> outside the image -> null
    expect(clientToImage(t, 10, 50)).toBeNull()
  })

  it('accounts for a scaled-down image (contain shrink)', () => {
    // 100x100 image inside a 50x50 element: scale 0.5, no letterbox.
    const t = target(100, 100, () => ({ left: 0, top: 0, width: 50, height: 50 }))
    expect(containFit(t)).toEqual({ x: 0, y: 0, scale: 0.5 })
    expect(clientToImage(t, 25, 25)).toEqual({ x: 50, y: 50 })
  })

  it('respects the element offset on screen', () => {
    const t = target(100, 100, () => ({ left: 30, top: 20, width: 100, height: 100 }))
    expect(clientToImage(t, 30, 20)).toEqual({ x: 0, y: 0 })
    expect(clientToImage(t, 130, 120)).toBeNull() // exactly on the far edge is out
  })
})
