import type { Point } from '../plc/interior-point'

// Snap-else-drop loose ends (SPEC §3 step 4): endpoints near an image border are
// docked onto it (sealing layers against the frame); short isolated specks whose
// both ends stay free are dropped. T-junctions are already shared in the skeleton
// graph, so node-to-node gap bridging is deferred.
export function snapLooseEnds(
  polylines: ReadonlyArray<ReadonlyArray<Point>>,
  width: number,
  height: number,
  tol: number,
): Point[][] {
  const snapPoint = (p: Point): Point => {
    let { x, y } = p
    if (x <= tol) x = 0
    else if (width - 1 - x <= tol) x = width - 1
    if (y <= tol) y = 0
    else if (height - 1 - y <= tol) y = height - 1
    return { x, y }
  }
  const onBorder = (p: Point): boolean =>
    p.x === 0 || p.x === width - 1 || p.y === 0 || p.y === height - 1
  const keyOf = (p: Point): string => `${p.x},${p.y}`

  // Pass 1: dock each polyline's two ends to a near border.
  const snapped = polylines.map((pl) => {
    const out = pl.map((p) => ({ ...p }))
    out[0] = snapPoint(out[0])
    out[out.length - 1] = snapPoint(out[out.length - 1])
    return out
  })

  // How often each endpoint coordinate is shared between polylines.
  const endCount = new Map<string, number>()
  for (const pl of snapped) {
    for (const p of [pl[0], pl[pl.length - 1]]) {
      endCount.set(keyOf(p), (endCount.get(keyOf(p)) ?? 0) + 1)
    }
  }
  const length = (pl: ReadonlyArray<Point>): number => {
    let s = 0
    for (let i = 1; i < pl.length; i++) {
      s += Math.hypot(pl[i].x - pl[i - 1].x, pl[i].y - pl[i - 1].y)
    }
    return s
  }

  // Pass 2: drop short specks whose both ends are free (off-border, unshared).
  return snapped.filter((pl) => {
    const a = pl[0]
    const b = pl[pl.length - 1]
    const aFree = !onBorder(a) && (endCount.get(keyOf(a)) ?? 0) <= 1
    const bFree = !onBorder(b) && (endCount.get(keyOf(b)) ?? 0) <= 1
    return !(aFree && bFree && length(pl) < 2 * tol)
  })
}
