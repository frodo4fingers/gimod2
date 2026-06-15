# GIMod 2.0 — Milestone 2: Material Branch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> **Environment note:** The assistant does not run `npm`/`vite`/`vitest` itself here. Each "Run:" step is executed by the **user**, who pastes back the result. A step is done only after the user confirms the expected output.

**Goal:** Implement Material mode end to end: a binary image → connected components → traced rectilinear contours → `PLCGraph` regions with true interior-point markers → on-canvas overlay → real `.poly` export.

**Architecture:** Pure core adds `core/trace/*` (component labeling, crack-following contour tracer, rings→PLC). `AlgorithmicEngine.extract('material')` composes them. The app gains a stacked overlay canvas and an "Erkennen" (extract) button.

**Tech Stack:** Same as M1 — Vite, TypeScript (strict), Biome, Vitest. Zero runtime deps.

**Builds on:** Milestone 1 (`PLCGraph`, `interiorPoint`, `BinaryImage`, store, base-layer, `.poly` writer).
**Source spec:** `docs/superpowers/specs/2026-06-15-gimod2-mvp-design.md` §6.1, §7.

---

## Design note: why crack-following, not Moore pixel-tracing

The contour tracer walks the **pixel-edge cracks** between this component and the background, keeping the interior on the right (a clockwise loop in y-down image coordinates). Each foreground pixel contributes up to four directed boundary cracks; they chain tail→head into one closed loop of integer corner points. This is deterministic and trivially correct to hand-check (a single pixel → its 4 corners), avoiding the off-by-one stopping-criterion bugs of Moore neighbor pixel tracing. Collinear corners are then removed, so a filled square collapses to its 4 corners.

## File Structure (this milestone)

- Create: `src/core/trace/components.ts` — connected-component labeling (4-connectivity)
- Create: `src/core/trace/contour.ts` — crack-following tracer + collinear simplification
- Create: `src/core/trace/rings-to-plc.ts` — rings → `PLCGraph` (nodes, edges, interior-point regions)
- Modify: `src/core/engine/algorithmic.ts` — wire `extract('material')`
- Modify: `tests/core/engine/algorithmic.test.ts` — material cases
- Create: `src/app/render/overlay.ts` — draw edges/nodes/markers on the overlay canvas
- Modify: `index.html` — stacked overlay canvas
- Modify: `src/styles/app.css` — canvas stack positioning
- Modify: `src/app/panels/toolbar.ts` — mode `<select>` + "Erkennen" button
- Modify: `src/app/main.ts` — keep mode in state, run extract, draw overlay
- Tests under `tests/core/trace/`

---

## Task 1: Connected-component labeling

**Files:**
- Create: `src/core/trace/components.ts`
- Test: `tests/core/trace/components.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// tests/core/trace/components.test.ts
import { describe, expect, it } from 'vitest'
import type { BinaryImage } from '../../../src/core/image/threshold'
import { labelComponents } from '../../../src/core/trace/components'

function bin(width: number, height: number, pixels: number[]): BinaryImage {
  return { data: new Uint8Array(pixels), width, height }
}

describe('labelComponents', () => {
  it('labels two separated runs as two components (4-connectivity)', () => {
    // row: fg, bg, fg, fg  → component 1 = {0}, component 2 = {2,3}
    const map = labelComponents(bin(4, 1, [1, 0, 1, 1]))
    expect(map.count).toBe(2)
    expect(Array.from(map.labels)).toEqual([1, 0, 2, 2])
  })

  it('does not connect diagonal-only neighbours', () => {
    // 2x2: fg at (0,0) and (1,1) touch only diagonally → two components
    const map = labelComponents(bin(2, 2, [1, 0, 0, 1]))
    expect(map.count).toBe(2)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/trace/components.test.ts`
Expected: FAIL — cannot resolve module.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/core/trace/components.ts
import type { BinaryImage } from '../image/threshold'

export interface ComponentMap {
  labels: Int32Array // 0 = background, 1..count = component id
  count: number
  width: number
  height: number
}

// 4-connectivity flood labeling of foreground (value 1) pixels.
export function labelComponents(bin: BinaryImage): ComponentMap {
  const { data, width, height } = bin
  const labels = new Int32Array(width * height)
  const stack: number[] = []
  let count = 0
  for (let seed = 0; seed < data.length; seed++) {
    if (data[seed] === 0 || labels[seed] !== 0) continue
    count++
    labels[seed] = count
    stack.push(seed)
    while (stack.length > 0) {
      const p = stack.pop()
      if (p === undefined) break
      const x = p % width
      const y = (p - x) / width
      const neighbours = [
        x > 0 ? p - 1 : -1,
        x < width - 1 ? p + 1 : -1,
        y > 0 ? p - width : -1,
        y < height - 1 ? p + width : -1,
      ]
      for (const q of neighbours) {
        if (q >= 0 && data[q] === 1 && labels[q] === 0) {
          labels[q] = count
          stack.push(q)
        }
      }
    }
  }
  return { labels, count, width, height }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/trace/components.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/core/trace/components.ts tests/core/trace/components.test.ts
git commit -m "feat(core): connected-component labeling" -m "Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 2: Crack-following contour tracer + collinear simplification

**Files:**
- Create: `src/core/trace/contour.ts`
- Test: `tests/core/trace/contour.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// tests/core/trace/contour.test.ts
import { describe, expect, it } from 'vitest'
import type { BinaryImage } from '../../../src/core/image/threshold'
import { labelComponents } from '../../../src/core/trace/components'
import { simplifyCollinear, traceContour } from '../../../src/core/trace/contour'

function bin(width: number, height: number, pixels: number[]): BinaryImage {
  return { data: new Uint8Array(pixels), width, height }
}

describe('traceContour', () => {
  it('single pixel traces to its 4 corners', () => {
    const map = labelComponents(bin(1, 1, [1]))
    expect(traceContour(map, 1)).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ])
  })

  it('filled square collapses to 4 corners after collinear simplification', () => {
    // 3x3 all foreground
    const map = labelComponents(bin(3, 3, [1, 1, 1, 1, 1, 1, 1, 1, 1]))
    const ring = simplifyCollinear(traceContour(map, 1))
    expect(ring).toEqual([
      { x: 0, y: 0 },
      { x: 3, y: 0 },
      { x: 3, y: 3 },
      { x: 0, y: 3 },
    ])
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/trace/contour.test.ts`
Expected: FAIL — cannot resolve module.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/core/trace/contour.ts
import type { Point } from '../plc/interior-point'
import type { ComponentMap } from './components'

// Trace the outer boundary of `label` by following pixel-edge cracks,
// keeping the interior on the right (clockwise loop in y-down coordinates).
export function traceContour(map: ComponentMap, label: number): Point[] {
  const { labels, width, height } = map
  const fg = (x: number, y: number): boolean =>
    x >= 0 && x < width && y >= 0 && y < height && labels[y * width + x] === label

  // Corner grid is (width+1) x (height+1); encode a corner as a single number.
  const cornerW = width + 1
  const key = (x: number, y: number): number => y * cornerW + x
  const next = new Map<number, number>()
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (labels[y * width + x] !== label) continue
      if (!fg(x, y - 1)) next.set(key(x, y), key(x + 1, y)) // top edge,    travel +x
      if (!fg(x + 1, y)) next.set(key(x + 1, y), key(x + 1, y + 1)) // right edge,  travel +y
      if (!fg(x, y + 1)) next.set(key(x + 1, y + 1), key(x, y + 1)) // bottom edge, travel -x
      if (!fg(x - 1, y)) next.set(key(x, y + 1), key(x, y)) // left edge,   travel -y
    }
  }

  // Start at the top-left corner of the topmost-leftmost pixel of this label.
  let start = -1
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] === label) {
      const x = i % width
      const y = (i - x) / width
      start = key(x, y)
      break
    }
  }
  if (start < 0) return []

  const ring: Point[] = []
  let cur = start
  for (let guard = 0; guard <= next.size; guard++) {
    ring.push({ x: cur % cornerW, y: (cur - (cur % cornerW)) / cornerW })
    const nx = next.get(cur)
    if (nx === undefined) break
    cur = nx
    if (cur === start) break
  }
  return ring
}

// Drop corners that lie on a straight run (zero cross product with neighbours).
export function simplifyCollinear(ring: ReadonlyArray<Point>): Point[] {
  const n = ring.length
  if (n < 3) return [...ring]
  const out: Point[] = []
  for (let i = 0; i < n; i++) {
    const a = ring[(i - 1 + n) % n]
    const b = ring[i]
    const c = ring[(i + 1) % n]
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
    if (cross !== 0) out.push(b)
  }
  return out
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/trace/contour.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/core/trace/contour.ts tests/core/trace/contour.test.ts
git commit -m "feat(core): crack-following contour tracer" -m "Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 3: Rings → PLCGraph

**Files:**
- Create: `src/core/trace/rings-to-plc.ts`
- Test: `tests/core/trace/rings-to-plc.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// tests/core/trace/rings-to-plc.test.ts
import { describe, expect, it } from 'vitest'
import { pointInPolygon } from '../../../src/core/plc/interior-point'
import { ringsToPlc } from '../../../src/core/trace/rings-to-plc'

const square = [
  { x: 0, y: 0 },
  { x: 4, y: 0 },
  { x: 4, y: 4 },
  { x: 0, y: 4 },
]

describe('ringsToPlc', () => {
  it('turns one ring into a closed region with an interior marker', () => {
    const g = ringsToPlc([square])
    expect(g.nodes).toHaveLength(4)
    expect(g.edges).toHaveLength(4)
    expect(g.edges[3]).toMatchObject({ n1: 3, n2: 0 }) // closed loop
    expect(g.regions).toHaveLength(1)
    expect(g.regions[0].marker).toBe(1)
    expect(g.regions[0].kind).toBe('region')
    expect(pointInPolygon(g.regions[0], square)).toBe(true)
  })

  it('assigns sequential markers and skips degenerate rings', () => {
    const tiny = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ]
    const g = ringsToPlc([square, tiny, square])
    expect(g.regions.map((r) => r.marker)).toEqual([1, 2])
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/trace/rings-to-plc.test.ts`
Expected: FAIL — cannot resolve module.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/core/trace/rings-to-plc.ts
import { type PLCGraph, addEdge, addNode, emptyGraph } from '../plc/graph'
import { type Point, interiorPoint } from '../plc/interior-point'

export function ringsToPlc(rings: ReadonlyArray<ReadonlyArray<Point>>): PLCGraph {
  const g = emptyGraph()
  let marker = 0
  for (const ring of rings) {
    if (ring.length < 3) continue
    marker++
    const ids = ring.map((p) => addNode(g, p.x, p.y))
    for (let i = 0; i < ids.length; i++) {
      addEdge(g, ids[i], ids[(i + 1) % ids.length])
    }
    const ip = interiorPoint(ring)
    g.regions.push({ x: ip.x, y: ip.y, marker, attribute: 0, kind: 'region' })
  }
  return g
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/trace/rings-to-plc.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/core/trace/rings-to-plc.ts tests/core/trace/rings-to-plc.test.ts
git commit -m "feat(core): rings to PLCGraph with interior markers" -m "Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 4: Wire `AlgorithmicEngine.extract('material')`

**Files:**
- Modify: `src/core/engine/algorithmic.ts`
- Modify: `tests/core/engine/algorithmic.test.ts`

- [ ] **Step 1: Update the test (material behaviour)**

Replace the whole file:

```ts
// tests/core/engine/algorithmic.test.ts
import { describe, expect, it } from 'vitest'
import type { BinaryImage } from '../../../src/core/image/threshold'
import { AlgorithmicEngine } from '../../../src/core/engine/algorithmic'

function bin(width: number, height: number, pixels: number[]): BinaryImage {
  return { data: new Uint8Array(pixels), width, height }
}

describe('AlgorithmicEngine', () => {
  it('has a name and a no-op load', async () => {
    const e = new AlgorithmicEngine()
    expect(e.name).toBe('Algorithmisch')
    await expect(e.load()).resolves.toBeUndefined()
  })

  it('material: empty input yields an empty graph', () => {
    const e = new AlgorithmicEngine()
    const g = e.extract(bin(2, 2, [0, 0, 0, 0]), { mode: 'material', tolerance: 3 })
    expect(g).toEqual({ nodes: [], edges: [], regions: [], holes: [] })
  })

  it('material: two blobs become two regions', () => {
    const e = new AlgorithmicEngine()
    // 5x1: blob A = {0,1}, gap, blob B = {3,4}
    const g = e.extract(bin(5, 1, [1, 1, 0, 1, 1]), { mode: 'material', tolerance: 3 })
    expect(g.regions).toHaveLength(2)
    expect(g.regions.map((r) => r.marker)).toEqual([1, 2])
  })

  it('trennlinien still returns empty (Milestone 3)', () => {
    const e = new AlgorithmicEngine()
    const g = e.extract(bin(5, 1, [1, 1, 0, 1, 1]), { mode: 'trennlinien', tolerance: 3 })
    expect(g).toEqual({ nodes: [], edges: [], regions: [], holes: [] })
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/engine/algorithmic.test.ts`
Expected: FAIL — "two blobs" expects 2 regions, current stub returns empty.

- [ ] **Step 3: Update the implementation**

Replace the whole file:

```ts
// src/core/engine/algorithmic.ts
import type { BinaryImage } from '../image/threshold'
import { type PLCGraph, emptyGraph } from '../plc/graph'
import type { Point } from '../plc/interior-point'
import { labelComponents } from '../trace/components'
import { simplifyCollinear, traceContour } from '../trace/contour'
import { ringsToPlc } from '../trace/rings-to-plc'
import type { Engine, ExtractParams } from './types'

export class AlgorithmicEngine implements Engine {
  name = 'Algorithmisch'

  async load(): Promise<void> {}

  extract(image: BinaryImage, params: ExtractParams): PLCGraph {
    if (params.mode === 'material') return extractMaterial(image)
    return emptyGraph() // Trennlinien → Milestone 3
  }
}

function extractMaterial(image: BinaryImage): PLCGraph {
  const map = labelComponents(image)
  const rings: Point[][] = []
  for (let label = 1; label <= map.count; label++) {
    const ring = simplifyCollinear(traceContour(map, label))
    if (ring.length >= 3) rings.push(ring)
  }
  return ringsToPlc(rings)
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/engine/algorithmic.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Run the full suite**

Run: `npm test`
Expected: PASS — all M1 + M2 core tests green.

- [ ] **Step 6: Commit**

```bash
git add src/core/engine/algorithmic.ts tests/core/engine/algorithmic.test.ts
git commit -m "feat(core): wire material extraction into AlgorithmicEngine" -m "Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 5: Overlay canvas + render

**Files:**
- Create: `src/app/render/overlay.ts`
- Modify: `index.html`
- Modify: `src/styles/app.css`

> DOM — verified in the browser in Task 6.

- [ ] **Step 1: Create `src/app/render/overlay.ts`**

```ts
import type { PLCGraph } from '../../core/plc/graph'

export function drawOverlay(
  canvas: HTMLCanvasElement,
  graph: PLCGraph,
  width: number,
  height: number,
): void {
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, width, height)

  // edges
  ctx.lineWidth = 1
  ctx.strokeStyle = 'rgba(0, 200, 255, 0.9)'
  ctx.beginPath()
  for (const e of graph.edges) {
    const a = graph.nodes[e.n1]
    const b = graph.nodes[e.n2]
    if (!a || !b) continue
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
  }
  ctx.stroke()

  // nodes
  ctx.fillStyle = 'rgba(0, 200, 255, 0.9)'
  for (const n of graph.nodes) ctx.fillRect(n.x - 1, n.y - 1, 2, 2)

  // region markers
  ctx.fillStyle = 'rgba(255, 200, 0, 0.95)'
  for (const r of graph.regions) {
    if (r.kind !== 'region') continue
    ctx.beginPath()
    ctx.arc(r.x, r.y, 3, 0, Math.PI * 2)
    ctx.fill()
  }
}
```

- [ ] **Step 2: Update `index.html`** — wrap the canvases in a stack

Replace the `<main id="stage">` block:

```html
      <main id="stage">
        <div id="canvas-stack">
          <canvas id="base"></canvas>
          <canvas id="overlay"></canvas>
        </div>
      </main>
```

- [ ] **Step 3: Update `src/styles/app.css`** — stack the overlay on the base

Replace the `#base { ... }` rule with:

```css
#canvas-stack {
  position: relative;
  line-height: 0;
}
#base {
  display: block;
  max-width: 100%;
  max-height: 100%;
  image-rendering: pixelated;
}
#overlay {
  position: absolute;
  top: 0;
  left: 0;
  max-width: 100%;
  max-height: 100%;
  pointer-events: none;
}
```

- [ ] **Step 4: Commit**

```bash
git add src/app/render/overlay.ts index.html src/styles/app.css
git commit -m "feat(app): stacked overlay canvas and graph renderer" -m "Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 6: Mode select, Extract button, wire it up

**Files:**
- Modify: `src/app/panels/toolbar.ts`
- Modify: `src/app/main.ts`

- [ ] **Step 1: Update `src/app/panels/toolbar.ts`**

Replace the whole file:

```ts
import type { Mode } from '../../core/engine/types'

export interface ToolbarCallbacks {
  onFile(file: File): void
  onThreshold(lo: number, hi: number): void
  onMode(mode: Mode): void
  onExtract(): void
  onExport(): void
}

export function mountToolbar(root: HTMLElement, cb: ToolbarCallbacks): void {
  root.innerHTML = `
    <input id="file" type="file" accept="image/*" />
    <select id="mode">
      <option value="material">Material</option>
      <option value="trennlinien">Trennlinien</option>
    </select>
    <label>Schwelle unten <input id="lo" type="range" min="0" max="255" value="0" /></label>
    <label>Schwelle oben <input id="hi" type="range" min="0" max="255" value="90" /></label>
    <button id="extract" type="button">Erkennen</button>
    <button id="export" type="button">Export .poly</button>
  `
  const lo = root.querySelector<HTMLInputElement>('#lo')
  const hi = root.querySelector<HTMLInputElement>('#hi')
  const file = root.querySelector<HTMLInputElement>('#file')
  const mode = root.querySelector<HTMLSelectElement>('#mode')
  const extractBtn = root.querySelector<HTMLButtonElement>('#extract')
  const exportBtn = root.querySelector<HTMLButtonElement>('#export')
  if (!lo || !hi || !file || !mode || !extractBtn || !exportBtn) return

  file.addEventListener('change', (e) => {
    const f = (e.target as HTMLInputElement).files?.[0]
    if (f) cb.onFile(f)
  })
  const emit = (): void => cb.onThreshold(Number(lo.value), Number(hi.value))
  lo.addEventListener('input', emit)
  hi.addEventListener('input', emit)
  mode.addEventListener('change', () => cb.onMode(mode.value as Mode))
  extractBtn.addEventListener('click', () => cb.onExtract())
  exportBtn.addEventListener('click', () => cb.onExport())
}
```

- [ ] **Step 2: Update `src/app/main.ts`**

Replace the whole file:

```ts
import { AlgorithmicEngine } from '../core/engine/algorithmic'
import type { Mode } from '../core/engine/types'
import { type RasterImage, downscale, toGrayscale } from '../core/image/raster'
import { type BinaryImage, binarize } from '../core/image/threshold'
import { type PLCGraph, emptyGraph } from '../core/plc/graph'
import { writePoly } from '../core/poly/write'
import { mountToolbar } from './panels/toolbar'
import { drawBinaryPreview } from './render/base-layer'
import { drawOverlay } from './render/overlay'
import { createStore } from './store'

interface AppState {
  source: RasterImage | null
  lo: number
  hi: number
  mode: Mode
  graph: PLCGraph
}

const engine = new AlgorithmicEngine()
const store = createStore<AppState>({
  source: null,
  lo: 0,
  hi: 90,
  mode: 'material',
  graph: emptyGraph(),
})
const base = document.querySelector<HTMLCanvasElement>('#base')
const overlay = document.querySelector<HTMLCanvasElement>('#overlay')

function currentBinary(): BinaryImage | null {
  const { source, lo, hi } = store.get()
  if (!source) return null
  const gray = toGrayscale(source)
  return binarize(gray, source.width, source.height, lo, hi)
}

function render(): void {
  const { source, graph } = store.get()
  if (!source || !base) return
  const bin = currentBinary()
  if (bin) drawBinaryPreview(base, source, bin)
  if (overlay) drawOverlay(overlay, graph, source.width, source.height)
}

async function loadFile(file: File): Promise<void> {
  const bitmap = await createImageBitmap(file)
  const off = new OffscreenCanvas(bitmap.width, bitmap.height)
  const ctx = off.getContext('2d')
  if (!ctx) return
  ctx.drawImage(bitmap, 0, 0)
  const raw = ctx.getImageData(0, 0, bitmap.width, bitmap.height)
  const source = downscale({ data: raw.data, width: raw.width, height: raw.height }, 1200)
  store.set({ source, graph: emptyGraph() })
}

function runExtract(): void {
  const bin = currentBinary()
  if (!bin) return
  const { mode } = store.get()
  store.set({ graph: engine.extract(bin, { mode, tolerance: 3 }) })
}

function exportPoly(): void {
  const { source, graph } = store.get()
  const text = writePoly(graph, { height: source?.height ?? 0, flipY: true })
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'gimod.poly'
  a.click()
  URL.revokeObjectURL(url)
}

const toolbarRoot = document.querySelector<HTMLElement>('#toolbar')
if (toolbarRoot) {
  mountToolbar(toolbarRoot, {
    onFile: (f) => void loadFile(f),
    onThreshold: (lo, hi) => store.set({ lo, hi }),
    onMode: (mode) => store.set({ mode }),
    onExtract: runExtract,
    onExport: exportPoly,
  })
}

function handlePasteImage(e: ClipboardEvent): void {
  const items = e.clipboardData?.items
  if (!items) return
  for (let i = 0; i < items.length; i++) {
    const it = items[i]
    if (it.type.startsWith('image/')) {
      const file = it.getAsFile()
      if (file) void loadFile(file)
      return
    }
  }
}

window.addEventListener('paste', handlePasteImage)
window.addEventListener('dragover', (e) => e.preventDefault())
window.addEventListener('drop', (e) => {
  e.preventDefault()
  const file = e.dataTransfer?.files?.[0]
  if (file) void loadFile(file)
})

store.subscribe(render)
```

- [ ] **Step 3: Verify types, lint, tests**

Run: `npm run typecheck`
Expected: no errors.

Run: `npm run lint`
Expected: no errors.

Run: `npm test`
Expected: all green.

- [ ] **Step 4: Manual browser verification**

Run: `npm run dev`
At `http://localhost:5173/gimod/`:
1. Load an image with distinct dark shapes on a light background, mode = **Material**.
2. Set the threshold so the shapes are magenta in the preview.
3. Click **Erkennen**.
   Expected: cyan outlines trace each shape, cyan node dots on the corners, a yellow marker dot sits *inside* each shape (never outside — the interior-point guarantee).
4. Click **Export .poly** and open the file.
   Expected: a node/segment/region count matching the shapes; region marker lines `i x y marker 0` with y flipped.

- [ ] **Step 5: Commit**

```bash
git add src/app/panels/toolbar.ts src/app/main.ts
git commit -m "feat(app): material extract button, mode select, overlay wiring" -m "Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Self-Review

**Spec coverage (§6.1 Material, §7):**
- Contour tracing → each region a closed polygon → Tasks 2, 3. ✓
- Connected components so each shape is its own region → Task 1. ✓
- Naive boundary following is correct for Material → crack tracer, Task 2. ✓
- Interior-point marker per region (not centroid) → Task 3 reuses M1 `interiorPoint`. ✓
- Nested contours = separate regions for now (§7): each connected component traced independently; a hole inside a blob is simply not traced as its own region yet — consistent with "real holes later." No nested-hole handling added, by design.
- Overlay preview + real `.poly` export → Tasks 5, 6. ✓
- Line/wall net as its own region (optional, §6.1): deferred — the foreground blobs already become regions; an explicit "wall net as one marked region" toggle is a later enhancement, not required for the milestone.

**Placeholder scan:** None. Trennlinien path still returns `emptyGraph()` — explicit, tested (Task 4), filled in M3.

**Type consistency:** `ComponentMap` (components.ts) consumed by `traceContour` (contour.ts); `Point` from `interior-point.ts` is the ring element everywhere; `ringsToPlc` returns `PLCGraph`; `extract` signature unchanged from the M1 `Engine` interface; `Mode` imported into both toolbar and main; `drawOverlay(canvas, graph, width, height)` called with exactly those args in main. Node lookups use `graph.nodes[e.n1]` — valid because `addNode` assigns `id === array index`.

---

## Next milestone

- **Milestone 3 — Trennlinien branch:** `core/skeleton/zhang-suen.ts`, `skeleton/graph.ts` (RDP), `skeleton/snap.ts` (snap-else-drop), `skeleton/flood.ts` (faces + background drop), wire `extract('trennlinien')`. Output: separator-line mode.
- **Milestone 4 — UI & editing:** region list (color/area/marker/hide/delete/reclassify), marker drag, scale-reference px→m, manual node edit, project save/load.
