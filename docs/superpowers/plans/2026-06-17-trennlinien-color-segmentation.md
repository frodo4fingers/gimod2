# Trennlinien Color-Segmentation Input Stage — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Trennlinien mode extract geological layers from *filled color-region maps* (each layer a solid color) instead of intensity-thresholded line drawings.

**Architecture:** The skeleton→graph→RDP→snap→frame→flood-faces pipeline (already built and tested) stays unchanged. Only the *input mask* changes: instead of binarizing by brightness, we quantize the source colors to a dominant palette, then mark the **color seams** (pixels whose 4-neighbor has a different palette label) as foreground. Seams are inherently closed, continuous 1–2px curves, so the skeleton no longer fragments and walls no longer leak. The bounding frame closes on **all four sides** (no "open top / drop sky") because in a filled map every color region is a real layer; the flood gives one marker per layer.

**Why this is the root cause:** Browser instrumentation on `gimod_test_1.png` (671×241) showed `skelPolylines: 209, nodes: 148` (should be ~4 boundary curves) and 3 of 5 flooded faces dropped with `touchesBorder: true`. Intensity thresholding `[0,90]` grabbed whole dark bands + antialiased edge fuzz → thick gappy foreground → fragmented skeleton → upper layers leaked to the open top and were dropped as "sky". The pipeline is sound; it was fed the wrong mask.

**Tech Stack:** Vite + TypeScript (strict, no framework) · Biome (single quotes, semicolons asNeeded, indentWidth 2, lineWidth 100) · Vitest. Zero runtime deps.

**Operating procedure (sandbox):** The assistant writes all code + tests. The USER runs every `npm`/`vitest` command via the `!` prefix and pastes the result. Commit per task with trailer `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`. Work on branch `milestone-3b-color-segmentation`; fast-forward merge to `main` when green.

---

## File Structure

- **Create** `src/core/image/segment.ts` — `quantizeColors` (dominant-palette quantization, antialiasing-robust) and `colorSeams` (palette-label boundary mask). Pure, no DOM.
- **Create** `tests/core/image/segment.test.ts` — unit tests for both functions.
- **Modify** `src/core/skeleton/trennlinien.ts` — close the bounding frame on all four sides (add the top edge).
- **Modify** `tests/core/engine/algorithmic.test.ts` — update the two-line engine test for the new closed-frame semantics (3 regions, no sky drop).
- **Modify** `src/app/main.ts` — for trennlinien mode build the mask from `colorSeams(quantizeColors(source))` instead of `binarize`; rename `currentBinary` → `currentMask`.
- **Modify** `src/app/panels/toolbar.ts` — disable the threshold sliders when mode ≠ material (they don't apply to color segmentation).
- **Modify** `src/styles/app.css` — scale the canvas stack to fill the stage (currently renders at native size in a large black area).

---

## Task 1: Dominant-palette color quantization

**Files:**
- Create: `src/core/image/segment.ts`
- Test: `tests/core/image/segment.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import type { RasterImage } from '../../../src/core/image/raster'
import { quantizeColors } from '../../../src/core/image/segment'

// Build an RGBA RasterImage from a flat list of [r,g,b] triples (alpha = 255).
function raster(width: number, height: number, rgb: number[][]): RasterImage {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < rgb.length; i++) {
    data[i * 4] = rgb[i][0]
    data[i * 4 + 1] = rgb[i][1]
    data[i * 4 + 2] = rgb[i][2]
    data[i * 4 + 3] = 255
  }
  return { data: data as Uint8ClampedArray<ArrayBuffer>, width, height }
}

const BLACK = [0, 0, 0]
const WHITE = [255, 255, 255]

describe('quantizeColors', () => {
  it('labels two flat colors as two palette entries', () => {
    const img = raster(4, 1, [BLACK, BLACK, WHITE, WHITE])
    const q = quantizeColors(img)
    expect(q.palette).toHaveLength(2)
    expect(q.labels[0]).toBe(q.labels[1])
    expect(q.labels[2]).toBe(q.labels[3])
    expect(q.labels[0]).not.toBe(q.labels[2])
  })

  it('drops a sub-threshold antialiased pixel and snaps it to the nearest layer', () => {
    // 4 black, 1 mid-gray, 4 white. minFraction 0.3 -> minCount 2, so gray (count 1) is excluded.
    const img = raster(9, 1, [BLACK, BLACK, BLACK, BLACK, [128, 128, 128], WHITE, WHITE, WHITE, WHITE])
    const q = quantizeColors(img, 0.3)
    expect(q.palette).toHaveLength(2)
    // gray (128) is nearer white (255) than black (0), so it joins the white layer.
    expect(q.labels[4]).toBe(q.labels[5])
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/image/segment.test.ts`
Expected: FAIL — `quantizeColors` is not defined / module not found.

- [ ] **Step 3: Write minimal implementation**

Create `src/core/image/segment.ts`:

```ts
import type { BinaryImage } from './threshold'
import type { RasterImage } from './raster'

export interface QuantizeResult {
  labels: Int32Array // dominant-palette index per pixel
  palette: Array<[number, number, number]> // RGB centroid of each layer color
  width: number
  height: number
}

// Quantize an image to its dominant colors and assign every pixel to the nearest
// one. Coarse 12-bit buckets (4 bits/channel) gather candidate colors; only buckets
// covering >= minFraction of the image survive, so thin antialiased boundary colors
// are discarded and their pixels snap onto the nearest real layer color.
export function quantizeColors(src: RasterImage, minFraction = 0.005): QuantizeResult {
  const { data, width, height } = src
  const n = width * height
  const count = new Map<number, number>()
  const sum = new Map<number, [number, number, number]>()
  for (let i = 0; i < n; i++) {
    const r = data[i * 4]
    const g = data[i * 4 + 1]
    const b = data[i * 4 + 2]
    const key = (r >> 4) | ((g >> 4) << 4) | ((b >> 4) << 8)
    count.set(key, (count.get(key) ?? 0) + 1)
    const s = sum.get(key)
    if (s) {
      s[0] += r
      s[1] += g
      s[2] += b
    } else {
      sum.set(key, [r, g, b])
    }
  }

  const minCount = Math.max(1, Math.floor(n * minFraction))
  const palette: Array<[number, number, number]> = []
  const centroid = (key: number, c: number): [number, number, number] => {
    const s = sum.get(key) as [number, number, number]
    return [Math.round(s[0] / c), Math.round(s[1] / c), Math.round(s[2] / c)]
  }
  for (const [key, c] of count) {
    if (c >= minCount) palette.push(centroid(key, c))
  }
  if (palette.length === 0) {
    for (const [key, c] of count) palette.push(centroid(key, c))
  }

  const labels = new Int32Array(n)
  for (let i = 0; i < n; i++) {
    const r = data[i * 4]
    const g = data[i * 4 + 1]
    const b = data[i * 4 + 2]
    let best = 0
    let bestD = Number.POSITIVE_INFINITY
    for (let k = 0; k < palette.length; k++) {
      const p = palette[k]
      const dr = r - p[0]
      const dg = g - p[1]
      const db = b - p[2]
      const d = dr * dr + dg * dg + db * db
      if (d < bestD) {
        bestD = d
        best = k
      }
    }
    labels[i] = best
  }
  return { labels, palette, width, height }
}

// Color seams: foreground where any 4-neighbor has a different palette label. The
// resulting curves are closed and continuous (region boundaries always close), which
// is exactly what the skeleton pipeline expects. (Defined in Task 2.)
export function colorSeams(q: {
  labels: Int32Array
  width: number
  height: number
}): BinaryImage {
  throw new Error('not implemented')
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/image/segment.test.ts -t quantizeColors`
Expected: PASS (both `quantizeColors` tests).

- [ ] **Step 5: Commit**

```bash
git add src/core/image/segment.ts tests/core/image/segment.test.ts
git commit -m "feat(core): dominant-palette color quantization"
```

---

## Task 2: Color-seam boundary mask

**Files:**
- Modify: `src/core/image/segment.ts` (replace the `colorSeams` stub)
- Test: `tests/core/image/segment.test.ts` (add cases)

- [ ] **Step 1: Write the failing test**

Append to `tests/core/image/segment.test.ts`:

```ts
import { colorSeams } from '../../../src/core/image/segment'

describe('colorSeams', () => {
  it('marks both pixels straddling a horizontal label change', () => {
    const labels = Int32Array.from([0, 0, 1, 1])
    const seams = colorSeams({ labels, width: 4, height: 1 })
    expect(Array.from(seams.data)).toEqual([0, 1, 1, 0])
  })

  it('marks the seam between two stacked regions', () => {
    // 3x3, top row label 0, middle+bottom label 1 -> seam on rows 0 and 1.
    const labels = Int32Array.from([0, 0, 0, 1, 1, 1, 1, 1, 1])
    const seams = colorSeams({ labels, width: 3, height: 3 })
    expect(Array.from(seams.data.slice(0, 3))).toEqual([1, 1, 1]) // row 0 all seam
    expect(Array.from(seams.data.slice(3, 6))).toEqual([1, 1, 1]) // row 1 all seam
    expect(Array.from(seams.data.slice(6, 9))).toEqual([0, 0, 0]) // row 2 interior
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/image/segment.test.ts -t colorSeams`
Expected: FAIL — `colorSeams` throws "not implemented".

- [ ] **Step 3: Write minimal implementation**

Replace the `colorSeams` stub in `src/core/image/segment.ts` with:

```ts
export function colorSeams(q: {
  labels: Int32Array
  width: number
  height: number
}): BinaryImage {
  const { labels, width, height } = q
  const data = new Uint8Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const l = labels[i]
      const diff =
        (x > 0 && labels[i - 1] !== l) ||
        (x < width - 1 && labels[i + 1] !== l) ||
        (y > 0 && labels[i - width] !== l) ||
        (y < height - 1 && labels[i + width] !== l)
      if (diff) data[i] = 1
    }
  }
  return { data, width, height }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/image/segment.test.ts`
Expected: PASS (all four tests: 2 quantize + 2 seams).

- [ ] **Step 5: Commit**

```bash
git add src/core/image/segment.ts tests/core/image/segment.test.ts
git commit -m "feat(core): color-seam boundary mask"
```

---

## Task 3: Close the bounding frame on all four sides

**Files:**
- Modify: `src/core/skeleton/trennlinien.ts:24-38`
- Test: `tests/core/engine/algorithmic.test.ts:47-57`

In a filled color map every region is a real layer, so there is no "sky" to drop. Closing the top edge seals the topmost layer instead of letting it leak to the border and be dropped. The flood's existing "drop border-touching face" rule stays as a safety net — with a fully closed frame it is inert, but it still drops any face that leaks out through an unsealed gap.

- [ ] **Step 1: Update the failing test**

In `tests/core/engine/algorithmic.test.ts` replace the existing two-line test (lines 47-57) with:

```ts
  it('trennlinien: a closed frame keeps every band between the separator lines', () => {
    const e = new AlgorithmicEngine()
    // 11x13 binary mask with two full-width separators (rows y=4, y=8). With the
    // frame closed on all four sides this yields three bands: rows 0-3, 5-7, 9-11.
    const g = e.extract(twoLineImage(), { mode: 'trennlinien', tolerance: 3 })
    expect(g.regions).toHaveLength(3)
    expect(g.regions.map((r) => r.marker)).toEqual([1, 2, 3])
    for (const r of g.regions) {
      expect(r.x).toBeGreaterThan(0)
      expect(r.x).toBeLessThan(10)
    }
    expect(g.edges.length).toBeGreaterThan(0)
  })
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/engine/algorithmic.test.ts`
Expected: FAIL — currently 2 regions (open top drops the upper band), test wants 3.

- [ ] **Step 3: Write minimal implementation**

In `src/core/skeleton/trennlinien.ts` replace the frame block (the comment + `const frame` literal, lines 23-38) with:

```ts
  // Outer frame: all four sides. In a filled color map every region is a real
  // layer, so the frame seals the outermost layers against the image border
  // instead of letting them leak out and be dropped.
  const frame: Point[][] = [
    [
      { x: 0, y: 0 },
      { x: 0, y: height - 1 },
    ],
    [
      { x: width - 1, y: 0 },
      { x: width - 1, y: height - 1 },
    ],
    [
      { x: 0, y: height - 1 },
      { x: width - 1, y: height - 1 },
    ],
    [
      { x: 0, y: 0 },
      { x: width - 1, y: 0 },
    ],
  ]
```

- [ ] **Step 4: Run the full suite to verify it passes**

Run: `npx vitest run`
Expected: PASS — all tests, including the updated three-band engine test.

- [ ] **Step 5: Commit**

```bash
git add src/core/skeleton/trennlinien.ts tests/core/engine/algorithmic.test.ts
git commit -m "feat(core): close Trennlinien frame on all four sides for filled maps"
```

---

## Task 4: Wire color segmentation into the app

**Files:**
- Modify: `src/app/main.ts:31-44,57-62`

The mask for trennlinien mode now comes from color segmentation; material keeps intensity thresholding. The same mask drives both the live preview (`drawBinaryPreview` paints seams magenta over the dimmed source — informative) and `runExtract`.

- [ ] **Step 1: Replace `currentBinary` with a mode-aware `currentMask`**

In `src/app/main.ts`, add the import near the other core imports:

```ts
import { colorSeams, quantizeColors } from '../core/image/segment'
```

Replace the `currentBinary` function (lines 31-36) with:

```ts
function currentMask(): BinaryImage | null {
  const { source, lo, hi, mode } = store.get()
  if (!source) return null
  if (mode === 'trennlinien') return colorSeams(quantizeColors(source))
  const gray = toGrayscale(source)
  return binarize(gray, source.width, source.height, lo, hi)
}
```

- [ ] **Step 2: Update the two callers**

In `render` (line 41) change `const bin = currentBinary()` to `const bin = currentMask()`.

In `runExtract` (line 58) change `const bin = currentBinary()` to `const bin = currentMask()`.

- [ ] **Step 3: Typecheck**

Run: `npm run typecheck`
Expected: zero errors. (`toGrayscale`/`binarize` are still used by the material branch, so their imports remain valid.)

- [ ] **Step 4: Run the full suite**

Run: `npx vitest run`
Expected: PASS — no test imports `currentBinary`; this is app-layer wiring.

- [ ] **Step 5: Commit**

```bash
git add src/app/main.ts
git commit -m "feat(app): drive Trennlinien from color segmentation"
```

---

## Task 5: Disable threshold sliders outside material mode

**Files:**
- Modify: `src/app/panels/toolbar.ts:29-40`

The "Schwelle unten/oben" sliders only affect intensity thresholding (material mode). In trennlinien mode they do nothing, so disable them to avoid confusion.

- [ ] **Step 1: Add a sync helper and call it on init + mode change**

In `src/app/panels/toolbar.ts`, after the `if (!lo || !hi ...) return` guard (line 29), add:

```ts
  const syncControls = (): void => {
    const isMaterial = mode.value === 'material'
    lo.disabled = !isMaterial
    hi.disabled = !isMaterial
  }
  syncControls()
```

Then change the mode listener (line 38) to also re-sync:

```ts
  mode.addEventListener('change', () => {
    syncControls()
    cb.onMode(mode.value as Mode)
  })
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`
Expected: zero errors.

- [ ] **Step 3: Manual check (USER)**

Run: `npm run dev`, open the app. The threshold sliders start disabled (trennlinien is the default mode). They are still disabled because material is a parked/disabled option.

- [ ] **Step 4: Commit**

```bash
git add src/app/panels/toolbar.ts
git commit -m "feat(app): disable threshold sliders when not in material mode"
```

---

## Task 6: Scale the canvas stack to fill the stage

**Files:**
- Modify: `src/styles/app.css:32-49`

The canvas renders at native pixel size (671×241) centered in a large dark stage, so the image looks tiny. Scale the stack to fit the stage while preserving aspect ratio; the drawing buffers stay native-resolution (crisp via `image-rendering: pixelated`), only the displayed size grows.

- [ ] **Step 1: Update the CSS**

Replace the `#canvas-stack`, `#base`, and `#overlay` rules (lines 32-49) with:

```css
#canvas-stack {
  position: relative;
  line-height: 0;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}
#base {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  image-rendering: pixelated;
}
#overlay {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
}
```

Both layers share the same native aspect ratio and the same `object-fit: contain` box, so they letterbox identically and stay pixel-aligned.

- [ ] **Step 2: Manual check (USER)**

Run: `npm run dev`, load `gimod_test_1.png`. The image now fills the stage (aspect preserved), and the cyan overlay still aligns with the strata boundaries.

- [ ] **Step 3: Commit**

```bash
git add src/styles/app.css
git commit -m "fix(app): scale canvas stack to fill the stage"
```

---

## Task 7: Browser verification (USER)

**No code.** Confirm the end-to-end result on the real image.

- [ ] **Step 1: Run the app**

Run: `npm run dev`, open `http://localhost:5173/gimod/`, load `gimod_test_1.png` (Trennlinien mode, the default).

- [ ] **Step 2: Verify the overlay**

Expect:
- Cyan separator curves follow every color boundary, continuous from frame to frame (no fragmented dashes).
- One yellow marker inside **each** color layer (≈5 for this image), including the top band.
- Adjacent layers share their common boundary (no doubled line).

- [ ] **Step 3: Verify export**

Click **Export .poly**. Confirm one region point per layer and shared interior segments (each separator listed once).

- [ ] **Step 4: Report**

Paste the result (screenshot or description). If a layer is missing or merged, re-run the browser instrumentation from the debugging session (log per-face `area/touchesBorder/bestDist`) to locate the failing layer before any further change.

---

## After all tasks pass

1. Fast-forward merge `milestone-3b-color-segmentation` → `main`.
2. Run `graphify update .`.
3. Update the project memory (`gimod2-project.md`): Trennlinien now consumes filled color maps via palette quantization + color seams; frame closed all four sides; every color region = a layer.

---

## Self-Review

**Spec coverage:** Root cause (wrong mask) → Tasks 1+2 (quantize + seams) + Task 4 (wiring). Closed-frame/no-sky-drop semantics → Task 3. Symptom-1 tiny canvas → Task 6. Slider irrelevance → Task 5. Verification → Task 7. All covered.

**Placeholder scan:** The `colorSeams` stub in Task 1 throws `'not implemented'` deliberately so Task 1's tests don't reference it and Task 2 replaces it via TDD. Every other step contains complete code. No TBD/TODO.

**Type consistency:** `quantizeColors(src, minFraction?)` returns `QuantizeResult { labels: Int32Array; palette: Array<[number,number,number]>; width; height }`. `colorSeams` accepts `{ labels: Int32Array; width; height }` (a structural subset of `QuantizeResult`, so passing the whole result is valid) and returns `BinaryImage` (from `./threshold`). `currentMask` returns `BinaryImage | null`, matching `engine.extract(image: BinaryImage, ...)`. Frame literal type `Point[][]` matches the existing `allLines` usage in `trennlinien.ts`. Consistent.
