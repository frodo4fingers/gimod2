# GIMod 2.0 — Milestone 3: Trennlinien (geological separator-line) Plan

> **Environment:** The assistant writes code + tests; the **user** runs every `npm`/`vitest`
> command via the `!` prefix and pastes the result. A step is done only after the user
> confirms the expected output. Batch test+impl so the guaranteed-red (missing module) step
> needs no extra round-trip.

**Goal:** Implement the *geological* mode end to end: a binary image of separator lines →
1-px skeleton → skeleton graph (polylines) → loose-end snapping → flood-fill faces →
`PLCGraph` whose **regions are the layers between the lines and whose layers share edges**,
exported as a valid bounded Triangle `.poly`.

**Source spec:** `SPEC.md` §3 "Modus Trennlinien" + outer-boundary note; design spec §6.2.

**Builds on:** M1 (`PLCGraph`, `interiorPoint`, `BinaryImage`, `.poly` writer, overlay) and
M2 (`labelComponents` flood pattern, overlay renderer already draws edges + markers, the
"Erkennen" button + `extract('trennlinien')` seam already wired).

---

## Design decisions (locked / flagged)

1. **Shared edges come for free.** A PLC defines regions by interior marker points over a
   *global* segment set; we emit each separator segment exactly once, so adjacent layers
   share it by construction. No per-face polygon tracing — flood-fill exists only to (a)
   enumerate faces, (b) drop the background, (c) place one interior marker per layer.

2. **Outer frame = left/right/bottom only** (spec §3 outer-boundary note). These three
   bbox segments seal the sides and floor so layers are closed. The **top is left open**:
   the face above the topography line reaches the top image border → flagged background →
   dropped (no marker). This is exactly the spec's "Randberührende Fläche = Hintergrund".
   *Flagged for the user:* if a drawing already fills the frame, the frame segments are
   redundant but harmless; if a model needs a closed top, that's a later toggle.

3. **Sealing rule (why flood needs an 8-connected wall + 4-connected flood):** Zhang-Suen
   skeletons and Bresenham lines are 8-connected. Flooding faces with **4-connectivity**
   guarantees the flood cannot slip through a diagonal wall gap. Walls are rasterized at
   the image-border pixels for L/R/bottom, so only the open top lets a face touch the
   border → that face is the background.

4. **Snap-else-drop** (locked since M2). An endpoint (degree-1 node) within `tolerance`
   of a nearer node **or** the L/R/bottom/top border snaps to it; otherwise its dangling
   stub (endpoint back to the first junction) is dropped. Snapping to an arbitrary point
   *on* another edge (T-insertion) is a refinement — deferred; node+border snapping seals
   the geological case (topography ends dock to the sides).

5. **Region marker = deepest interior pixel of the face** (max distance-to-wall), robust
   for thin/concave layers; falls back to the face pixel nearest its centroid. Reuses the
   M1 interior-point idea but on the raster face, not a single ring.

---

## File structure (this milestone)

- Create `src/core/skeleton/zhang-suen.ts` — `skeletonize(bin): BinaryImage`
- Create `src/core/skeleton/graph.ts` — skeleton → `{ nodes, polylines }`
- Create `src/core/skeleton/rdp.ts` — Ramer–Douglas–Peucker simplification
- Create `src/core/skeleton/snap.ts` — snap-else-drop loose ends (nodes + border)
- Create `src/core/skeleton/faces.ts` — rasterize walls + frame, 4-flood faces, drop
  border faces, deepest-interior marker per face
- Create `src/core/skeleton/trennlinien.ts` — compose the pipeline → `PLCGraph`
- Modify `src/core/engine/algorithmic.ts` — dispatch `extract('trennlinien')`
- Modify `src/app/panels/toolbar.ts` — re-enable Trennlinien as the live mode
- Tests under `tests/core/skeleton/`

Overlay already renders edges + region markers, so no app render changes are needed beyond
confirming Trennlinien output flows through `runExtract()` (already mode-driven).

---

## Task 1 — Zhang-Suen skeletonization
`src/core/skeleton/zhang-suen.ts` + `tests/core/skeleton/zhang-suen.test.ts`

Iterative two-subpass Zhang-Suen thinning of foreground (1) pixels until no change.
Tests: a 3-px-thick horizontal bar thins to a 1-px centerline of the same length and
stays connected; a single pixel survives.

## Task 2 — Skeleton → graph
`src/core/skeleton/graph.ts` + test

Classify each skeleton pixel by its 8-neighbour count: 1 = endpoint, 2 = path, ≥3 =
junction. Nodes = endpoints ∪ junctions. Trace each path pixel-run between two nodes into
an ordered polyline (list of points incl. both end nodes). `SkeletonGraph { nodes: Point[];
polylines: Point[][] }`. Test: a "T" of skeleton pixels → 1 junction + 3 endpoints, 3
polylines each ending at the junction.

## Task 3 — RDP simplification
`src/core/skeleton/rdp.ts` + test

`rdp(points, eps): Point[]` standard recursive max-perpendicular-distance split. Test:
collinear run collapses to its 2 endpoints; an L keeps its 3 corners at small eps.

## Task 4 — Snap-else-drop loose ends
`src/core/skeleton/snap.ts` + test

Input simplified polylines + nodes + image (w,h) + tolerance. For each degree-1 endpoint:
snap to the nearest node within tolerance, else to the nearest L/R/bottom/top border within
tolerance (move the endpoint onto the border line); else drop that polyline's dangling stub.
Returns updated polylines/nodes. Test: an endpoint one px short of the left border snaps to
x=0; an isolated short stub far from anything is dropped.

## Task 5 — Rasterize + flood faces
`src/core/skeleton/faces.ts` + test

`facesToMarkers(polylines, width, height, tolerance): Point[]`:
1. Paint walls on a `w×h` grid: Bresenham each polyline segment **plus** the L/R/bottom
   frame (x=0, x=w-1, y=h-1).
2. 4-connectivity flood non-wall pixels into face components.
3. Drop any face that touches an image-border pixel (only the open top qualifies → the
   sky/background).
4. For each kept face, return its deepest-interior pixel (max distance-to-nearest-wall;
   tie-break nearest-to-centroid) as the marker point.

Test: a single horizontal line across a 7×7 grid (with L/R/bottom frame) → **2** faces, one
marker in the upper half, one in the lower; opening the top means the topmost face touching
y=0 is dropped — verify the kept-marker count and that each marker's y lands on the correct
side of the line.

## Task 6 — Compose + wire + verify
`src/core/skeleton/trennlinien.ts`, modify `algorithmic.ts`, re-enable toolbar option

`extractTrennlinien(bin, tolerance)`: skeletonize → graph → rdp(each polyline) → snap →
build `PLCGraph` (dedup nodes, one edge per segment incl. frame) → `facesToMarkers` →
push one `region` per marker (sequential markers, `interiorPoint` already raster-derived).
Dispatch it from `AlgorithmicEngine.extract` when `mode==='trennlinien'`; re-enable the
Trennlinien `<option>` (drop `disabled`). Tests: empty image → empty graph; a two-layer
image → 2 regions sharing the middle edge. Then `npm run typecheck && npm run lint &&
npm test`, then browser-verify a geological cross-section: cyan separator lines, one yellow
marker centered in each layer, sky has none; `.poly` export has shared middle segments.

---

## Self-review checklist (fill at the end)
- [ ] Shared edge between two layers emitted exactly once (grep the `.poly` segment list).
- [ ] Sky/background dropped (no marker above topography).
- [ ] Every kept layer has exactly one interior marker, provably inside (raster face pixel).
- [ ] Trennlinien is the live default; Material still parked but intact.
- [ ] Trennlinien empty-input path tested; no placeholders left.

## Next milestone
M4 — UI & editing: region list (colour/area/marker/hide/delete/reclassify), marker drag,
scale-reference px→m, manual node edit, project save/load.
