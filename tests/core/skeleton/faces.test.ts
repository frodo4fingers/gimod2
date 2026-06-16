import { describe, expect, it } from 'vitest'
import { facesToMarkers } from '../../../src/core/skeleton/faces'

describe('facesToMarkers', () => {
  it('two stacked layers between topography and a separator; sky dropped', () => {
    // 7x7. Left/right/bottom frame + topography line (y=1) + separator (y=3).
    // Top is open → the face above topography touches y=0 → background, dropped.
    const markers = facesToMarkers(
      [
        { a: { x: 0, y: 1 }, b: { x: 6, y: 1 } }, // topography
        { a: { x: 0, y: 3 }, b: { x: 6, y: 3 } }, // separator
        { a: { x: 0, y: 0 }, b: { x: 0, y: 6 } }, // left frame
        { a: { x: 6, y: 0 }, b: { x: 6, y: 6 } }, // right frame
        { a: { x: 0, y: 6 }, b: { x: 6, y: 6 } }, // bottom frame
      ],
      7,
      7,
    )
    expect(markers).toHaveLength(2)
    const ys = markers.map((m) => m.y).sort((p, q) => p - q)
    expect(ys[0]).toBe(2) // layer between topography and separator
    expect(ys[1]).toBeGreaterThanOrEqual(4) // layer between separator and floor
    expect(ys[1]).toBeLessThanOrEqual(5)
    for (const m of markers) {
      expect(m.x).toBeGreaterThan(0)
      expect(m.x).toBeLessThan(6)
    }
  })

  it('a fully open frame-less grid yields no faces (all background)', () => {
    expect(facesToMarkers([], 5, 5)).toHaveLength(0)
  })
})
