# GIMod 2.0 — MVP Design Spec

- **Date:** 2026-06-15
- **Source spec:** [`SPEC.md`](../../../SPEC.md) (German)
- **Status:** Design approved, pre-implementation
- **Scope of this spec:** SPEC §6 phases 1–8 **and** 11 (no AI)

---

## 1. Goal & scope

GIMod 2.0 is a browser tool: **image in → detected 2D geometry → Triangle `.poly` (PLC) out**. It is a web rebuild of the old PyQt [GIMod](https://github.com/frodo4fingers/gimod). Static, GitHub-Pages-deployable, works offline.

**In scope (this spec):**

- Algorithmic engine (threshold + tracing/skeleton), both line-modes.
- Image load (file / drag&drop / paste / downscale).
- Threshold binarization (shared low/high stage) with live preview.
- Mode switch: Material / Trennlinien.
- Material branch: contour tracing → PLCGraph.
- Trennlinien branch: skeleton → graph → snap → flood-fill (SPEC §3).
- Preview, region list, reclassify (region/background/hole), marker drag.
- `.poly` export (y-flip, optional px→m scale).
- Manual node editing + project save/load (phase 11).

**Out of scope (deferred to their own specs):**

- Local AI engine (SlimSAM/MobileSAM via ONNX / transformers.js).
- External AI adapter (provider + key handling unresolved).
- Meshing, drawing tools (World/Rectangle/Circle/Line/Polygon), pyGIMLi dependency.
- Real nested holes — nested contours become **separate regions** for now (SPEC §7).

The **Engine interface is built now** so AI engines plug in later without a core rewrite.

## 2. Stack & tooling

- **Vite + TypeScript** (strict mode). No UI framework.
- **Biome** — lint + format.
- **Vitest** — unit tests on the pure core. (Author writes tests; user runs `npm test`.)
- **GitHub Actions → GitHub Pages.** `base: '/gimod/'` in `vite.config.ts` for project-pages asset paths.
- **Zero runtime dependencies** for the MVP core. (Future AI engines arrive as lazy-loaded chunks, not initial bundle.)
- **UI copy:** German (matches source spec + audience). **Code / identifiers / comments:** English.

TypeScript does not affect GitHub-Pages deployability: Vite compiles TS → static JS/HTML/CSS in `dist/`; Pages serves the static bundle. Identical to the plain-JS case plus a build step Vite runs regardless.

## 3. Architecture

Three layers: **pure core** (no DOM, fully tested) · **DOM shell** (imperative, thin) · **tooling**. The split is deliberate: the geometry/graph math is unit-testable in isolation, and the UI is just a renderer of state. **UI imports core; core never imports UI.**

```
src/
  core/                     # pure TS — Vitest-covered, no DOM/canvas
    plc/graph.ts            # PLCGraph types + ops (addNode/Edge, area, validate)
    plc/interior-point.ts   # TRUE interior point (X-Wing fix)
    image/raster.ts         # ImageData → grayscale, downscale
    image/threshold.ts      # shared low/high binarize
    trace/contour.ts        # Material: Moore-neighbor boundary trace → rings
    trace/rings-to-plc.ts   # rings → PLCGraph (+ optional line-net region)
    skeleton/zhang-suen.ts  # thinning → 1px skeleton
    skeleton/graph.ts       # skeleton → nodes(ends/junctions)+polylines, RDP-simplify
    skeleton/snap.ts        # loose-end snap-in-tolerance / drop-stub
    skeleton/flood.ts       # face flood-fill → regions, background detect
    poly/write.ts           # PLCGraph → .poly (y-flip, px→m scale)
    project/io.ts           # serialize/parse project JSON (save/load, phase 11)
    engine/types.ts         # Engine interface {name, load, extract}
    engine/algorithmic.ts   # AlgorithmicEngine: mode → pipeline
  app/                      # DOM, no framework
    store.ts                # tiny observable store (~50 lines, no dependency)
    render/base-layer.ts    # image canvas — drawn ONCE
    render/overlay.ts       # regions/edges/nodes/markers — redrawn on change
    panels/toolbar.ts       # load, mode, threshold+tolerance sliders, extract, export
    panels/region-list.ts   # color, #nodes, area, marker edit, hide, delete, reclassify
    interact/marker-drag.ts
    interact/node-edit.ts   # phase 11
    interact/scale-ref.ts   # draw reference segment for px→m scale
    main.ts                 # wiring
  styles/
tests/                      # specs + tiny hand-built bitmap fixtures + golden .poly
index.html · vite.config.ts · biome.json · tsconfig.json
.github/workflows/deploy.yml
```

Each core module has **one purpose**, operates on **plain data** (typed arrays + plain objects), and is independently testable. When a module grows beyond one clear job, split it.

## 4. Central data model — PLCGraph

All engines and both modes converge on this single structure. The `.poly` writer maps it 1:1 — no polygon decomposition, because `.poly` *is* nodes + segments + regions.

```ts
interface PLCNode   { id: number; x: number; y: number }            // image coords
interface PLCEdge   { id: number; n1: number; n2: number; marker?: number }
interface PLCRegion { x: number; y: number; marker: number; attribute: number; kind: RegionKind }
interface PLCHole   { x: number; y: number }
type RegionKind = 'region' | 'background' | 'hole'

interface PLCGraph {
  nodes: PLCNode[]
  edges: PLCEdge[]
  regions: PLCRegion[]
  holes: PLCHole[]
}
```

- **Coordinates:** image space, origin top-left, y-down. The export flips y; nothing else mirrors (centralizes the GIMod 1.x "upside-down" fix).
- `kind` decides what is exported: `background` → dropped (no marker), `hole` → a hole point, `region` → a region marker.
- A single polygon is just the special case "one ring, no shared edges." A planar graph (Trennlinien) shares edges between faces.
- Region **attribute** vs **marker:** `marker` is the Triangle region marker; `attribute` is the area constraint field (default 0 in MVP).

## 5. Engine interface

```ts
interface BinaryImage { data: Uint8Array; width: number; height: number } // 1 = line/foreground
interface ExtractParams { mode: 'material' | 'trennlinien'; tolerance: number; /* … */ }

interface Engine {
  name: string
  load(): Promise<void>             // lazy; algorithmic = no-op
  extract(image: BinaryImage, params: ExtractParams): PLCGraph
}
```

`AlgorithmicEngine.load()` is a no-op. `extract()` dispatches on `params.mode` to the Material or Trennlinien pipeline. Every engine returns a complete geometry unprompted (no per-click interaction).

## 6. Pipelines

### 6.1 Material mode

Line is real material (e.g. cell wall) and may be its own region.

1. Binarize (shared threshold).
2. **Moore-neighbor boundary tracing** → closed rings.
3. Rings → PLCGraph; each ring = one region.
4. Optional: the line/wall net as its own region with its own marker.
5. Interior point per region (§7).

Nested contours → **separate regions** for now (real holes later). Naive boundary-following is correct here.

### 6.2 Trennlinien mode (SPEC §3)

Line only separates layers; neighbors must **share a common edge**.

1. Binarize the lines (shared threshold).
2. **Zhang-Suen thinning** → 1px skeleton.
3. **Skeleton → graph:** pixel degree decides — deg-1 = endpoint, deg≥3 = junction → become nodes; deg-2 runs between them → polylines → **RDP-simplify**.
4. **Loose-end snapping:** snap each loose end to the nearest node / edge / border **within a live tolerance**; if nothing is in range and the stub is short, **drop it** (decision, SPEC §7). Loose ends are visualized; snapped/dropped counts reported. This is the named failure point — see §10.
5. **Flood-fill** faces (bounded by skeleton + bbox); each fill = candidate region; place an interior marker.
6. **Border-touching fill = background** → no marker → dropped.

**Outer boundary (geological section):** left/right/bottom are straight bounding-box edges (omittable if the drawing fills the frame). The irregular **upper edge (topography)** is just one of the black lines — no special logic; its ends snap to the side borders.

## 7. Key algorithm decisions

- **Contour trace** → Moore-neighbor boundary following. Nested contours = separate regions (holes later).
- **Interior point** (X-Wing fix) → scanline at the region's mid-y, take the midpoint of the widest interior span. Cheap, survives concave shapes, never lands outside. Upgrade path: polylabel (pole of inaccessibility).
- **Skeleton → graph** → degree classification (deg-1 end / deg≥3 junction → nodes; deg-2 runs → polylines), RDP simplification.
- **Snapping** → snap-in-tolerance else drop-short-stub. "Extend-to-nearest-hit" is a later toggle.
- **Flood-fill** → fills bounded by skeleton + bbox; border-touching fill → background (dropped); marker via interior-point.
- **State** → tiny custom observable store, no signals library (keeps zero-dependency / no-framework).
- **Render** → two stacked canvases: base image drawn once + overlay redrawn on edit. Honors the GIMod 1.x "no full redraw per polygon" lesson cheaply.

## 8. UI

```
┌────────────────────────────────────────────┬──────────────────┐
│ toolbar: [load] mode:(Material|Trennlinien) │  REGION LIST     │
│ thr:[lo▮──hi] tol:[──▮] [Extract] [Export]  │  ▣ r1 12n A=… m=1│
├────────────────────────────────────────────┤  ▣ r2  8n A=… m=2│
│                                             │  ☐ bg  …  [hole▾]│
│      canvas: dimmed image                   │  …               │
│      + colored regions + nodes + ⊕ markers  │  [+ scale ref]   │
│                                             │  [save] [load]   │
└────────────────────────────────────────────┴──────────────────┘
```

- **Toolbar:** load, mode switch, threshold (low/high) + tolerance sliders, Extract, Export.
- **Region list:** per region — color swatch, node count, area, editable marker, show/hide, delete, reclassify (region / background / hole).
- **Canvas interactions:** marker drag, node edit (phase 11), reference-segment drawing for px→m scale, image drag&drop/paste.

## 9. Data flow

`load → store.image` → sliders **live-preview** binarization (cheap) → **Extract** runs `engine.extract(binary, params) → PLCGraph → store.graph` → edits (reclassify / marker drag / node edit / marker text) mutate `store.graph` → overlay redraws → **Export** runs `poly.write(graph, {scale, flip}) → download` · **Save/Load** via `project.io` JSON.

Threshold preview is live; full extract runs on the Extract button (or debounced) since skeletonization is heavier.

## 10. Error handling

- **Snapping (the risky step, SPEC §3.4):** visualize loose ends, live tolerance slider, report "N snapped / M dropped." This is where the Trennlinien branch most often fails; make the failure visible and tunable rather than silent.
- **Validate PLCGraph before export:** every region marker lands inside exactly one face; no marker outside its shape; warn on zero regions.
- **Guards:** image load → downscale cap on huge images; extract with no image → friendly stop; export with no regions → warn.

## 11. Testing

Vitest on every `core/*` pure function. Fixtures = tiny hand-built bitmaps with known expected graphs; golden `.poly` strings; concave / X-Wing interior-point cases; skeleton on a 'T' and a loop; flood-fill on a divided square; project save/load round-trip; poly node/edge-count round-trip. User runs `npm test`; the assistant never runs tests in this environment.

## 12. Deployment

- `vite build` → `dist/` static assets.
- GitHub Actions workflow builds and deploys `dist/` to Pages.
- `base: '/gimod/'` so assets resolve under `username.github.io/gimod/`.
- Future AI engines load as separate lazy chunks → no initial-bundle bloat, stays offline-capable after first model fetch.

## 13. Build phasing (becomes the implementation plan)

1. **Scaffold** — Vite/TS/Biome/Vitest/Pages workflow, Engine interface, PLCGraph + tests.
2. **Image load** — file / drag&drop / paste / downscale.
3. **Threshold binarize** + live preview.
4. **Mode switch** — Material / Trennlinien.
5. **Material branch** — contour trace → PLCGraph + interior-point.
6. **Trennlinien branch** — skeleton → graph → snap → flood-fill.
7. **Preview / region list / reclassify / marker drag.**
8. **`.poly` export** — y-flip, scale.
9. **Phase 11** — manual node editing + project save/load.

## 14. Lessons from GIMod 1.x applied (SPEC §8)

- Incremental render (two-canvas overlay), not a full redraw per polygon.
- No PyQt4/5 dual-support fragility — web removes it entirely.
- True interior point + manual drag — no centroid landing outside the shape.
- y-flip centralized in the `.poly` writer — no upside-down background.

## 15. Resolved open points (SPEC §7)

- **Loose ends** → snap-else-drop-stub (extend-to-hit available later as a toggle).
- **External AI** → out of scope for this spec.
- **Nested contours** → separate regions now, real holes later.
