# GIMod 2.0 — Task Tracker & Session Handoff

_Last updated: 2026-06-18 (end of session)_

## ▶ Resume here tomorrow (2026-06-19) — Milestone 3c
On branch `milestone-3b-color-segmentation`. M1/M2/M3 merged to `main`. M3b (color
segmentation) works and is committed here but NOT merged. M2/M3 checklists below are
historical.

1. `cd /home/fd/projects/private/gimod2`.
2. Run `{ npx vitest run; npm run typecheck; npm run lint; } > test.log 2>&1` and paste
   test.log — fix any loupe (commit 5b99925) type/lint nit first.
3. Read the approved plan: `/home/fd/.claude/plans/glistening-spinning-raccoon.md`
   (label-boundary tracer — fixes the 163-vs-32 over-segmentation from 1-px-thin layers
   shattering the seam-mask/skeleton pipeline; trace boundaries on the crack lattice).
4. Build `src/core/trace/label-boundaries.ts` + tests + engine/main wiring per the plan.
   Assistant writes code+tests; **you** run the `! npm …` commands and paste results.
5. Verify on `gimod_test_0a.png` (~32 markers, no shatter; loupe shows clean boundaries),
   re-confirm `gimod_test_1.png` (~5). Then ff-merge → `main`, `graphify update .`.

Full detail in auto-memory `gimod2-project.md`.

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
