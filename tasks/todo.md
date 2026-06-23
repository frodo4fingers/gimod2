# GIMod 2.0 — Task Tracker & Session Handoff

_Last updated: 2026-06-21 (end of session)_

## ▶ Status
M1, M2, M3, **M3b/M3c + dark-mark pipeline all merged to `main`** (head `bb65d9e`, 54 tests
green). The image→colour-label→crack-lattice→`.poly` core is complete. Next milestone is
**M4 (UI & editing)** — drafted below, **not yet started**. M2/M3 checklists further down
are historical.

---

# Milestone 4 — UI & Editing

**Progress (branch `milestone-4-ui`):** Phases 0,1,2,3,5,6 built & green (63 tests).
Phase 4 (manual node/edge editing) is the only one left — deferred as the riskiest,
untested DOM work; build it last, on explicit go-ahead, after a browser pass over the
rest. **Deferred within Phase 6:** strict "marker inside exactly one face" export
validation — the crack-lattice tracer emits edges, not faces, so that needs a planar-face
reconstructor; only the cheap guards (zero-region export, no-image extract, bad-image
load) shipped. Commits: ba68566 (P0), 2bbb8a7 (P1), 07b090b (P2), abd51bd+92e0b3d (P3),
143eaf2 (P5), Phase 6 next.

## Goal
Turn the one-shot extractor into an editor: list/inspect/reclassify/delete regions, drag
markers, draw nodes by hand, set a px→metre scale, and save/load a project. This is where
the operator cleans up what the algorithm got wrong (e.g. the `gimod_test_1` antialiasing
slivers become a one-click delete instead of an algorithm problem).

Spec scope: SPEC §6 phases 7, 8, 11 + the `interact/` and `panels/region-list.ts`,
`core/project/io.ts` modules named in the design doc. New branch `milestone-4-ui`.

## Design decisions to lock first (these shape everything)

1. **Region identity.** `PLCRegion` is positional today (no id); the list needs stable
   handles across edits. Add `id: number` to `PLCRegion` (assigned at trace time, monotonic)
   and key all list rows / hidden-set / selection by it. `marker` stays the Triangle
   material number (user-editable, may collide intentionally); `id` is internal and unique.

2. **Coordinate mapping (shared util).** Canvas is letterboxed in the stage via CSS
   `object-fit: contain`; `loupe.ts` already does client→image-px mapping through that
   letterbox. Extract that math into `src/app/interact/canvas-coords.ts`
   (`clientToImage(stack, base, ev) → {x,y} | null`) and reuse it in the loupe, marker-drag,
   node-edit and scale-ref so there is exactly one source of truth for the transform.

3. **Edit model.** All edits mutate `store.graph` immutably (`store.set({ graph: next })`)
   and the overlay redraws from the new graph — no canvas mutation in place. Keeps the
   GIMod 1.x "no full redraw per polygon" lesson honoured (overlay is cheap, base is static).

4. **Hide vs delete.** *Hide* is UI-only (a `Set<regionId>` in app state, not in the graph,
   excluded from the overlay only). *Delete* removes the region from `graph.regions`
   (its boundary edges stay — Triangle merges the marker-less area into its neighbour at
   mesh time, which is exactly what we want for a spurious sliver).

5. **Marker validity.** Free drag; do not hard-constrain to the face (cheap and predictable).
   Instead validate on export and in the list: a marker not strictly inside exactly one
   closed face is flagged (red row + export warning). Reuse the even-odd / interior test
   ideas already in `core/plc/interior-point.ts`.

## Phases (each = one commit on `milestone-4-ui`)

### Phase 0 — store + region id + coord util  `feat(app): region ids and shared canvas-coords`
- [ ] Add `id` to `PLCRegion`; assign it in `traceLabelBoundaries` markers (and the skeleton
      `facesToMarkers` fallback) so every region carries a stable id. Update any region
      construction sites; keep `.poly` output byte-identical (id is not written).
- [ ] New `src/app/interact/canvas-coords.ts` with `clientToImage(...)`; refactor `loupe.ts`
      to consume it (no behaviour change). Unit-test the transform with a known letterbox.
- [ ] Extend `AppState` with `selection: number | null`, `hidden: Set<number>`,
      `scale: number` (px→unit, default 1), `pxPerUnit`/`refSegment` as needed.

### Phase 1 — region list panel  `feat(app): region list with reclassify/hide/delete`
- [ ] `src/app/panels/region-list.ts` mounted into the existing empty `#sidebar`.
- [ ] Row per `kind==='region'`: colour swatch (sample the source at the marker px),
      node/area readout (area via `polygonArea` over the region's ring — needs the ring; if
      not readily available, show marker coords + edge count for MVP and defer true area),
      editable **marker number**, **show/hide** toggle, **delete**, **reclassify**
      (region / background / hole) `<select>`.
- [ ] Selecting a row highlights its marker in the overlay (and vice-versa on canvas click).
- [ ] Reclassify mutates `region.kind`; background → dropped on export, hole → hole point
      (writer already honours `kind`).

### Phase 2 — marker drag  `feat(app): drag region markers`
- [ ] `src/app/interact/marker-drag.ts`: pointerdown near a marker (hit-test in image px via
      canvas-coords) → drag → `store.set` new marker x/y on pointermove → commit on pointerup.
- [ ] Cursor affordance; ignore drags that start far from any marker so canvas stays pannable
      later. Re-validate the dragged marker's face membership for the list flag.

### Phase 3 — px→m scale reference  `feat(app): scale reference for metric export`
- [ ] `src/app/interact/scale-ref.ts`: a "Set scale" toolbar toggle → draw a 2-point segment
      on the canvas → prompt for real length + unit → `scale = realLength / pixelLength` into
      `store`. Show the active scale + a clear button in the toolbar/sidebar.
- [ ] Wire `exportPoly` to pass `store.scale` into `writePoly` (writer already supports it).

### Phase 4 — manual node editing (SPEC phase 11)  `feat(app): manual node and edge editing`
- [ ] `src/app/interact/node-edit.ts`: an "Edit nodes" mode — drag an existing node
      (snap-radius hit-test) to move it; click an edge to insert a node; delete a selected
      node (re-stitching its two edges or removing a dangling one). All via graph mutation.
- [ ] Keep it minimal and reversible; this is the riskiest phase — gate behind an explicit
      mode toggle so normal viewing is never affected.

### Phase 5 — project save/load (SPEC phase 11)  `feat(core): project save/load json round-trip`
- [ ] `src/core/project/io.ts`: `serializeProject(state) → string` /
      `parseProject(string) → state`. Payload = schema version, source image (data URL or
      re-encoded PNG), `graph`, `scale`, `mode`, `lo/hi`. Pure, no DOM.
- [ ] Toolbar **Save** (download `.gimod.json`) and **Load** (file input → restore state →
      re-render). Loading restores graph + scale without re-extracting.
- [ ] Vitest: graph + scale + mode round-trip is loss-less (node/edge/region counts and
      coords identical).

### Phase 6 — guards, validation, polish  `feat(app): export validation and edit guards`
- [ ] Export with zero regions → friendly warning, no empty download.
- [ ] Export validation: every `region` marker strictly inside exactly one face → otherwise
      list the offending region ids and confirm-or-cancel.
- [ ] Extract with no image / load of a non-image → friendly stop (some already exist; audit).

## Verification (per phase, then end-to-end)
1. After each phase: assistant writes code+tests; **you** run
   `{ npx vitest run; npm run typecheck; npm run lint; } > test.log 2>&1` and paste it.
   DOM-only modules gate on typecheck+lint; pure core (`canvas-coords`, `project/io`) gets
   Vitest.
2. End-to-end on `gimod_test_2.png`: extract → list shows 17 rows → delete a sliver →
   reclassify one region to hole → drag a marker → set a 2-point scale (e.g. "100 m") →
   export and confirm `.poly` markers are scaled and the deleted/hole regions are handled →
   save project → reload page → load project → identical state.
3. `gimod_test_1.png`: confirm the antialiasing slivers are now a trivial multi-select delete.
4. When green: ff-merge `milestone-4-ui` → `main`, `graphify update .`, update memory.

## Open questions (resolve at review)
- **True region area** in the list needs each region's polygon ring; the crack-lattice tracer
  produces edges+marker, not a per-region ring. Options: (a) MVP shows edge-count + marker
  coords now, add area later; (b) reconstruct rings by walking faces. Recommend (a) for M4.
- **Save payload size:** embedding the source image as a data URL is simplest but bloats the
  JSON. Acceptable for MVP; note it.
- **Scale unit:** store the unit string for display only, or bake into export comment? MVP:
  numeric scale only, unit shown in UI.

_Full architecture context in auto-memory `gimod2-project.md`._

## Operating procedure (this environment)
- Assistant writes all code & tests with Write/Edit.
- **You run** `npm install` / `npm test` / `npm run typecheck` / `npm run lint` / `npm run dev` via the `!` prefix (sandbox swallows their output) and paste back.
- DOM code has no unit tests → its gate is `npm run typecheck` + `npm run lint`. Pure core is covered by Vitest.
- Commit per task (with `Co-Authored-By: Claude Opus 4.8` trailer); branch per milestone; fast-forward merge to `main` when green.
- Pages deploy workflow (`.github/workflows/deploy.yml`) triggers on push to `main` — needs a GitHub remote (none configured yet).
- Dev URL is `http://localhost:5173/gimod/` (Vite `base: '/gimod/'`).

## Status

### Decisions (locked)
- [x] Language: **TypeScript** (strict, no framework)
- [x] Trennlinien loose ends: **snap-if-near-else-drop-stub** (extend-to-hit = later toggle)
- [x] Testing: **Vitest on the pure core**; user runs it
- [x] Scope: **SPEC phases 1–8 + 11, NO AI**
- [x] Material contour tracer: **crack-following** (pixel-edge), not Moore

### Milestone 1 — Foundation ✅ DONE (merged to `main`, 16 tests green)
- [x] Scaffold (Vite/TS/Biome/Vitest), Pages CI
- [x] `core/plc/graph.ts`, `core/plc/interior-point.ts` (X-Wing fix)
- [x] `core/image/raster.ts`, `core/image/threshold.ts`
- [x] `core/poly/write.ts` (y-flip, scale), `core/engine/{types,algorithmic}.ts`
- [x] `app/store.ts`, `app/render/base-layer.ts`, `app/panels/toolbar.ts`, `app/main.ts`
- [x] Shell works: load (file/drop/paste) → live binarize → export empty `.poly`

### Milestone 2 — Material 🔲 PLANNED, NOT IMPLEMENTED
Plan: `docs/superpowers/plans/2026-06-15-gimod2-material.md`
- [ ] T1 connected-component labeling — `src/core/trace/components.ts`
- [ ] T2 crack-following contour tracer + collinear simplify — `src/core/trace/contour.ts`
- [ ] T3 rings → PLCGraph (interior markers) — `src/core/trace/rings-to-plc.ts`
- [ ] T4 wire `extract('material')` — `src/core/engine/algorithmic.ts` (+ test update)
- [ ] T5 overlay canvas + renderer — `src/app/render/overlay.ts`, `index.html`, `app.css`
- [ ] T6 mode select + "Erkennen" button + wiring — `toolbar.ts`, `main.ts` + browser verify

### Milestone 3 — Trennlinien 🔲 NOT PLANNED YET
Zhang-Suen skeleton → skeleton-graph (RDP) → snap-else-drop loose ends → flood-fill faces → border-touching face = background (dropped). Wire `extract('trennlinien')`.

### Milestone 4 — UI & editing 🔲 NOT PLANNED YET
Region list (color/area/marker/hide/delete/reclassify) · marker drag · scale-reference px→m · manual node edit · project save/load (`core/project/io.ts`).

## Out of scope (their own later specs)
Local AI (SlimSAM/MobileSAM), external AI adapter, meshing, drawing tools, pyGIMLi dependency, real nested holes.

## Open questions (deferred, non-blocking)
- Trennlinien loose ends: add "extend-to-nearest-hit" toggle later.
- External AI: provider + key handling (browser key vs mini-proxy).
- Nested contours → real holes (currently each becomes a separate region).

## Review (this session)
- Authored spec + M1 plan + M2 plan via brainstorming → writing-plans.
- Implemented M1 fully TDD: 16 tests green, typecheck/lint clean, browser-verified, merged to `main`.
- Caught & fixed live: `vite.config` import (vitest/config), unused `engine` const, paste-handler iterability, TS 5.7 `Uint8ClampedArray<ArrayBuffer>` generic, Biome `.claude` exclusion.

## Milestone 4 — Phase 4: manual node/edge editing (branch phase4-node-edit)
Pure, immutable PLC edits in `src/core/plc/edit.ts` + `node-edit.ts` interaction + 3rd interactMode 'node'.
- [x] core ops: moveNode, deleteNode(+incident edges, reindex), deleteEdge, connectNodes(no dup/self-loop), splitEdge — `src/core/plc/edit.ts` + tests
- [x] interaction: `src/app/interact/node-edit.ts` — drag node=move, click edge=split+drag, shift-click=connect, empty=deselect
- [x] state: AppState.nodeSelection, InteractMode 'node'; mount + Delete/Backspace=deleteNode — `main.ts`
- [x] toolbar "Edit nodes" toggle (.active) + handle.setNodeMode — `toolbar.ts`
- [x] overlay: white-ringed selected node — `overlay.ts`
- [ ] gate: user runs `{ npx vitest run; npm run typecheck; npm run lint; } > test.log 2>&1`
- [ ] browser verify: drag a vertex, split an edge, connect two nodes, delete a node; export .poly stays valid
Deferred to v2: draw a brand-new free-floating polyline boundary (split+connect already reshapes/closes existing ones).
