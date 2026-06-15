# GIMod 2.0 — Milestone 1: Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> **Environment note:** In this workspace the assistant does not run `npm`/`vite`/`vitest` itself (sandbox swallows output). Each "Run:" step is executed by the **user**, who pastes back the result. Treat a step as done only after the user confirms the expected output.

**Goal:** Stand up the Vite+TS project and the fully-tested pure core (PLCGraph, interior-point, raster, threshold, `.poly` writer, Engine seam, observable store) plus a minimal shell that loads an image, live-binarizes it, and exports `.poly`.

**Architecture:** Pure core in `src/core/*` (no DOM, Vitest-covered) + thin imperative DOM shell in `src/app/*`. UI imports core; core never imports UI. Single observable store holds app state.

**Tech Stack:** Vite, TypeScript (strict), Biome (lint/format), Vitest, GitHub Actions → Pages. Zero runtime dependencies.

**Source spec:** `docs/superpowers/specs/2026-06-15-gimod2-mvp-design.md`

---

## File Structure (this milestone)

- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `biome.json`, `index.html`
- Create: `.github/workflows/deploy.yml`
- Create: `src/core/plc/graph.ts` — PLCGraph types + ops
- Create: `src/core/plc/interior-point.ts` — true interior point (X-Wing fix)
- Create: `src/core/image/raster.ts` — grayscale + downscale
- Create: `src/core/image/threshold.ts` — shared-band binarize
- Create: `src/core/poly/write.ts` — PLCGraph → `.poly`
- Create: `src/core/engine/types.ts` — Engine interface
- Create: `src/core/engine/algorithmic.ts` — AlgorithmicEngine (extract stubbed until M2/M3)
- Create: `src/app/store.ts` — tiny observable store
- Create: `src/app/render/base-layer.ts` — draws image + binary preview
- Create: `src/app/panels/toolbar.ts` — load/threshold/export controls
- Create: `src/app/main.ts` — wiring
- Create: `src/styles/app.css`
- Tests under `tests/` mirroring `src/core/*`

---

## Task 1: Project scaffold

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `biome.json`, `index.html`, `src/main-smoke.ts`

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "gimod2",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit",
    "lint": "biome check .",
    "format": "biome format --write ."
  },
  "devDependencies": {
    "@biomejs/biome": "^1.9.4",
    "typescript": "^5.6.0",
    "vite": "^5.4.0",
    "vitest": "^2.1.0"
  }
}
```

- [ ] **Step 2: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "noImplicitReturns": true,
    "verbatimModuleSyntax": true,
    "skipLibCheck": true,
    "isolatedModules": true,
    "noEmit": true
  },
  "include": ["src", "tests", "vite.config.ts"]
}
```

- [ ] **Step 3: Create `vite.config.ts`**

```ts
import { defineConfig } from 'vite'

export default defineConfig({
  base: '/gimod/',
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
})
```

- [ ] **Step 4: Create `biome.json`** (at repo root, per project convention)

```json
{
  "$schema": "https://biomejs.dev/schemas/1.9.4/schema.json",
  "organizeImports": { "enabled": true },
  "files": { "ignore": ["dist", "node_modules", "coverage"] },
  "formatter": { "enabled": true, "indentStyle": "space", "indentWidth": 2, "lineWidth": 100 },
  "linter": {
    "enabled": true,
    "rules": { "recommended": true }
  },
  "javascript": { "formatter": { "quoteStyle": "single", "semicolons": "asNeeded" } }
}
```

- [ ] **Step 5: Create `index.html`**

```html
<!doctype html>
<html lang="de">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>GIMod 2.0</title>
    <link rel="stylesheet" href="/src/styles/app.css" />
  </head>
  <body>
    <div id="app">
      <header id="toolbar"></header>
      <main id="stage">
        <canvas id="base"></canvas>
      </main>
      <aside id="sidebar"></aside>
    </div>
    <script type="module" src="/src/app/main.ts"></script>
  </body>
</html>
```

- [ ] **Step 6: Create `src/main-smoke.ts`** (temporary, deleted in Task 9)

```ts
export const smoke = true
```

- [ ] **Step 7: Install and verify toolchain**

Run: `npm install`
Expected: dependencies install, no errors.

Run: `npm test`
Expected: vitest reports "No test files found" (exit 0 or a clean "no tests" message — acceptable at this stage).

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "chore: scaffold Vite + TS + Biome + Vitest"
```

---

## Task 2: PLCGraph types and operations

**Files:**
- Create: `src/core/plc/graph.ts`
- Test: `tests/core/plc/graph.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// tests/core/plc/graph.test.ts
import { describe, expect, it } from 'vitest'
import { addEdge, addNode, emptyGraph, polygonArea } from '../../../src/core/plc/graph'

describe('PLCGraph', () => {
  it('emptyGraph has empty collections', () => {
    const g = emptyGraph()
    expect(g).toEqual({ nodes: [], edges: [], regions: [], holes: [] })
  })

  it('addNode assigns incrementing ids and stores coords', () => {
    const g = emptyGraph()
    expect(addNode(g, 1, 2)).toBe(0)
    expect(addNode(g, 3, 4)).toBe(1)
    expect(g.nodes).toEqual([
      { id: 0, x: 1, y: 2 },
      { id: 1, x: 3, y: 4 },
    ])
  })

  it('addEdge assigns incrementing ids and stores endpoints', () => {
    const g = emptyGraph()
    addNode(g, 0, 0)
    addNode(g, 1, 0)
    expect(addEdge(g, 0, 1, 5)).toBe(0)
    expect(g.edges).toEqual([{ id: 0, n1: 0, n2: 1, marker: 5 }])
  })

  it('polygonArea of a unit square is 1', () => {
    expect(
      polygonArea([
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 1, y: 1 },
        { x: 0, y: 1 },
      ]),
    ).toBeCloseTo(1)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/plc/graph.test.ts`
Expected: FAIL — cannot resolve `src/core/plc/graph`.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/core/plc/graph.ts
export type RegionKind = 'region' | 'background' | 'hole'

export interface PLCNode {
  id: number
  x: number
  y: number
}
export interface PLCEdge {
  id: number
  n1: number
  n2: number
  marker?: number
}
export interface PLCRegion {
  x: number
  y: number
  marker: number
  attribute: number
  kind: RegionKind
}
export interface PLCHole {
  x: number
  y: number
}
export interface PLCGraph {
  nodes: PLCNode[]
  edges: PLCEdge[]
  regions: PLCRegion[]
  holes: PLCHole[]
}

export function emptyGraph(): PLCGraph {
  return { nodes: [], edges: [], regions: [], holes: [] }
}

export function addNode(g: PLCGraph, x: number, y: number): number {
  const id = g.nodes.length
  g.nodes.push({ id, x, y })
  return id
}

export function addEdge(g: PLCGraph, n1: number, n2: number, marker?: number): number {
  const id = g.edges.length
  g.edges.push({ id, n1, n2, marker })
  return id
}

export function polygonArea(points: ReadonlyArray<{ x: number; y: number }>): number {
  let s = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    s += a.x * b.y - b.x * a.y
  }
  return Math.abs(s) / 2
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/plc/graph.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/core/plc/graph.ts tests/core/plc/graph.test.ts
git commit -m "feat(core): PLCGraph types and operations"
```

---

## Task 3: True interior point (X-Wing fix)

**Files:**
- Create: `src/core/plc/interior-point.ts`
- Test: `tests/core/plc/interior-point.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// tests/core/plc/interior-point.test.ts
import { describe, expect, it } from 'vitest'
import { interiorPoint, pointInPolygon } from '../../../src/core/plc/interior-point'

const square = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 },
]

// U-shape: centroid falls OUTSIDE the polygon (the old X-Wing bug case)
const uShape = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 7, y: 10 },
  { x: 7, y: 3 },
  { x: 3, y: 3 },
  { x: 3, y: 10 },
  { x: 0, y: 10 },
]

describe('interiorPoint', () => {
  it('square: returned point is inside', () => {
    expect(pointInPolygon(interiorPoint(square), square)).toBe(true)
  })

  it('U-shape: returned point is inside even though centroid is not', () => {
    const centroid = {
      x: uShape.reduce((s, p) => s + p.x, 0) / uShape.length,
      y: uShape.reduce((s, p) => s + p.y, 0) / uShape.length,
    }
    expect(pointInPolygon(centroid, uShape)).toBe(false) // proves the trap exists
    expect(pointInPolygon(interiorPoint(uShape), uShape)).toBe(true)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/plc/interior-point.test.ts`
Expected: FAIL — cannot resolve module.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/core/plc/interior-point.ts
export interface Point {
  x: number
  y: number
}

export function pointInPolygon(p: Point, ring: ReadonlyArray<Point>): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]
    const b = ring[j]
    const straddles = a.y > p.y !== b.y > p.y
    if (straddles && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside
    }
  }
  return inside
}

// Scanline at the ring's mid-y; return the midpoint of the widest interior span.
// Robust for concave shapes where the centroid lands outside.
export function interiorPoint(ring: ReadonlyArray<Point>): Point {
  let minY = Number.POSITIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  for (const p of ring) {
    if (p.y < minY) minY = p.y
    if (p.y > maxY) maxY = p.y
  }
  // Nudge off exact vertex rows to avoid grazing intersections.
  const y = minY + (maxY - minY) * 0.5009
  const xs: number[] = []
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]
    const b = ring[j]
    if (a.y > y !== b.y > y) {
      xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x))
    }
  }
  xs.sort((m, n) => m - n)
  let bestMid = ring[0].x
  let bestWidth = -1
  for (let i = 0; i + 1 < xs.length; i += 2) {
    const width = xs[i + 1] - xs[i]
    if (width > bestWidth) {
      bestWidth = width
      bestMid = (xs[i] + xs[i + 1]) / 2
    }
  }
  return { x: bestMid, y }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/plc/interior-point.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/core/plc/interior-point.ts tests/core/plc/interior-point.test.ts
git commit -m "feat(core): true interior point for concave regions"
```

---

## Task 4: Image raster — grayscale and downscale

**Files:**
- Create: `src/core/image/raster.ts`
- Test: `tests/core/image/raster.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// tests/core/image/raster.test.ts
import { describe, expect, it } from 'vitest'
import { downscale, toGrayscale } from '../../../src/core/image/raster'

// 2x1 RGBA: black pixel then white pixel
const img = { data: new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]), width: 2, height: 1 }

describe('raster', () => {
  it('toGrayscale uses luma weights', () => {
    const g = toGrayscale(img)
    expect(Array.from(g)).toEqual([0, 255])
  })

  it('downscale caps the longest side and keeps aspect ratio', () => {
    const big = { data: new Uint8ClampedArray(40 * 20 * 4), width: 40, height: 20 }
    const small = downscale(big, 10)
    expect(small.width).toBe(10)
    expect(small.height).toBe(5)
  })

  it('downscale returns the original when already small enough', () => {
    const out = downscale(img, 100)
    expect(out.width).toBe(2)
    expect(out.height).toBe(1)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/image/raster.test.ts`
Expected: FAIL — cannot resolve module.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/core/image/raster.ts
export interface RasterImage {
  data: Uint8ClampedArray // RGBA
  width: number
  height: number
}

export function toGrayscale(img: RasterImage): Uint8Array {
  const { data, width, height } = img
  const out = new Uint8Array(width * height)
  for (let i = 0; i < width * height; i++) {
    const r = data[i * 4]
    const g = data[i * 4 + 1]
    const b = data[i * 4 + 2]
    out[i] = (0.299 * r + 0.587 * g + 0.114 * b) | 0
  }
  return out
}

export function downscale(img: RasterImage, maxSide: number): RasterImage {
  const longest = Math.max(img.width, img.height)
  if (longest <= maxSide) return img
  const factor = maxSide / longest
  const width = Math.max(1, Math.round(img.width * factor))
  const height = Math.max(1, Math.round(img.height * factor))
  const out = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    const sy = Math.min(img.height - 1, Math.floor(y / factor))
    for (let x = 0; x < width; x++) {
      const sx = Math.min(img.width - 1, Math.floor(x / factor))
      const si = (sy * img.width + sx) * 4
      const di = (y * width + x) * 4
      out[di] = img.data[si]
      out[di + 1] = img.data[si + 1]
      out[di + 2] = img.data[si + 2]
      out[di + 3] = img.data[si + 3]
    }
  }
  return { data: out, width, height }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/image/raster.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/core/image/raster.ts tests/core/image/raster.test.ts
git commit -m "feat(core): grayscale and downscale"
```

---

## Task 5: Threshold binarization (shared band)

**Files:**
- Create: `src/core/image/threshold.ts`
- Test: `tests/core/image/threshold.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// tests/core/image/threshold.test.ts
import { describe, expect, it } from 'vitest'
import { binarize } from '../../../src/core/image/threshold'

describe('binarize', () => {
  it('marks pixels inside [lo, hi] as foreground', () => {
    const gray = new Uint8Array([0, 50, 100, 200])
    const bin = binarize(gray, 4, 1, 0, 80)
    expect(Array.from(bin.data)).toEqual([1, 1, 0, 0])
    expect(bin.width).toBe(4)
    expect(bin.height).toBe(1)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/image/threshold.test.ts`
Expected: FAIL — cannot resolve module.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/core/image/threshold.ts
export interface BinaryImage {
  data: Uint8Array // 1 = foreground (line), 0 = background
  width: number
  height: number
}

// Shared band: foreground where gray value is within [lo, hi].
// Black lines on light background → lo small, hi the cutoff.
export function binarize(
  gray: Uint8Array,
  width: number,
  height: number,
  lo: number,
  hi: number,
): BinaryImage {
  const data = new Uint8Array(width * height)
  for (let i = 0; i < data.length; i++) {
    const v = gray[i]
    data[i] = v >= lo && v <= hi ? 1 : 0
  }
  return { data, width, height }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/image/threshold.test.ts`
Expected: PASS (1 test).

- [ ] **Step 5: Commit**

```bash
git add src/core/image/threshold.ts tests/core/image/threshold.test.ts
git commit -m "feat(core): shared-band threshold binarization"
```

---

## Task 6: `.poly` writer (Triangle PLC, y-flip, scale)

**Files:**
- Create: `src/core/poly/write.ts`
- Test: `tests/core/poly/write.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// tests/core/poly/write.test.ts
import { describe, expect, it } from 'vitest'
import { addEdge, addNode, emptyGraph } from '../../../src/core/plc/graph'
import { writePoly } from '../../../src/core/poly/write'

describe('writePoly', () => {
  it('emits a Triangle .poly with y flipped, one region, no holes', () => {
    const g = emptyGraph()
    addNode(g, 0, 0)
    addNode(g, 4, 0)
    addNode(g, 4, 4)
    addNode(g, 0, 4)
    addEdge(g, 0, 1)
    addEdge(g, 1, 2)
    addEdge(g, 2, 3)
    addEdge(g, 3, 0)
    g.regions.push({ x: 2, y: 2, marker: 2, attribute: 0, kind: 'region' })

    const out = writePoly(g, { height: 10, scale: 1, flipY: true })
    expect(out).toBe(
      [
        '4 2 0 0',
        '0 0 10',
        '1 4 10',
        '2 4 6',
        '3 0 6',
        '4 0',
        '0 0 1',
        '1 1 2',
        '2 2 3',
        '3 3 0',
        '0',
        '1',
        '0 2 8 2 0',
        '',
      ].join('\n'),
    )
  })

  it('drops background regions and routes hole-kind regions into the holes section', () => {
    const g = emptyGraph()
    g.regions.push({ x: 1, y: 1, marker: 1, attribute: 0, kind: 'region' })
    g.regions.push({ x: 2, y: 2, marker: 0, attribute: 0, kind: 'background' })
    g.regions.push({ x: 3, y: 3, marker: 0, attribute: 0, kind: 'hole' })
    const out = writePoly(g, { height: 10, flipY: false })
    const lines = out.trimEnd().split('\n')
    // ...nodes(0) segments(0)... then holes section, then regions section
    expect(lines).toEqual(['0 2 0 0', '0 0', '1', '0 3 3', '1', '0 1 1 1 0'])
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/poly/write.test.ts`
Expected: FAIL — cannot resolve module.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/core/poly/write.ts
import type { PLCGraph } from '../plc/graph'

export interface PolyOptions {
  height: number // source image height in px, for the y-flip
  scale?: number // px → unit (e.g. metres); default 1
  flipY?: boolean // default true
}

export function writePoly(g: PLCGraph, opts: PolyOptions): string {
  const scale = opts.scale ?? 1
  const flipY = opts.flipY ?? true
  const tx = (x: number): number => x * scale
  const ty = (y: number): number => (flipY ? opts.height - y : y) * scale

  const holePts = [...g.holes, ...g.regions.filter((r) => r.kind === 'hole')]
  const regions = g.regions.filter((r) => r.kind === 'region')
  const hasEdgeMarker = g.edges.some((e) => e.marker !== undefined)

  const lines: string[] = []
  // nodes: <#nodes> <dim=2> <#attrs=0> <#boundary markers=0>
  lines.push(`${g.nodes.length} 2 0 0`)
  for (const n of g.nodes) lines.push(`${n.id} ${tx(n.x)} ${ty(n.y)}`)
  // segments: <#segments> <#boundary markers>
  lines.push(`${g.edges.length} ${hasEdgeMarker ? 1 : 0}`)
  for (const e of g.edges) {
    lines.push(hasEdgeMarker ? `${e.id} ${e.n1} ${e.n2} ${e.marker ?? 0}` : `${e.id} ${e.n1} ${e.n2}`)
  }
  // holes: <#holes> then <id> <x> <y>
  lines.push(`${holePts.length}`)
  holePts.forEach((h, i) => lines.push(`${i} ${tx(h.x)} ${ty(h.y)}`))
  // regions: <#regions> then <id> <x> <y> <marker> <maxArea>
  lines.push(`${regions.length}`)
  regions.forEach((r, i) => lines.push(`${i} ${tx(r.x)} ${ty(r.y)} ${r.marker} ${r.attribute}`))

  return `${lines.join('\n')}\n`
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/poly/write.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/core/poly/write.ts tests/core/poly/write.test.ts
git commit -m "feat(core): Triangle .poly writer with y-flip and scale"
```

---

## Task 7: Engine interface and AlgorithmicEngine stub

**Files:**
- Create: `src/core/engine/types.ts`
- Create: `src/core/engine/algorithmic.ts`
- Test: `tests/core/engine/algorithmic.test.ts`

> The Material/Trennlinien branches arrive in Milestones 2 and 3. Here `extract` returns an empty graph so the seam and wiring are real and testable now.

- [ ] **Step 1: Write the failing test**

```ts
// tests/core/engine/algorithmic.test.ts
import { describe, expect, it } from 'vitest'
import { AlgorithmicEngine } from '../../../src/core/engine/algorithmic'

describe('AlgorithmicEngine', () => {
  it('has a name and a no-op load', async () => {
    const e = new AlgorithmicEngine()
    expect(e.name).toBe('Algorithmisch')
    await expect(e.load()).resolves.toBeUndefined()
  })

  it('extract returns an empty graph for now', () => {
    const e = new AlgorithmicEngine()
    const g = e.extract({ data: new Uint8Array(4), width: 2, height: 2 }, { mode: 'material', tolerance: 3 })
    expect(g).toEqual({ nodes: [], edges: [], regions: [], holes: [] })
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/core/engine/algorithmic.test.ts`
Expected: FAIL — cannot resolve module.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/core/engine/types.ts
import type { BinaryImage } from '../image/threshold'
import type { PLCGraph } from '../plc/graph'

export type Mode = 'material' | 'trennlinien'

export interface ExtractParams {
  mode: Mode
  tolerance: number
}

export interface Engine {
  name: string
  load(): Promise<void>
  extract(image: BinaryImage, params: ExtractParams): PLCGraph
}
```

```ts
// src/core/engine/algorithmic.ts
import type { BinaryImage } from '../image/threshold'
import { type PLCGraph, emptyGraph } from '../plc/graph'
import type { Engine, ExtractParams } from './types'

export class AlgorithmicEngine implements Engine {
  name = 'Algorithmisch'

  async load(): Promise<void> {}

  extract(_image: BinaryImage, _params: ExtractParams): PLCGraph {
    // Material branch → Milestone 2, Trennlinien branch → Milestone 3.
    return emptyGraph()
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/core/engine/algorithmic.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/core/engine/types.ts src/core/engine/algorithmic.ts tests/core/engine/algorithmic.test.ts
git commit -m "feat(core): Engine interface and AlgorithmicEngine seam"
```

---

## Task 8: Tiny observable store

**Files:**
- Create: `src/app/store.ts`
- Test: `tests/app/store.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// tests/app/store.test.ts
import { describe, expect, it, vi } from 'vitest'
import { createStore } from '../../src/app/store'

describe('createStore', () => {
  it('notifies subscribers on set and merges patches', () => {
    const store = createStore({ count: 0, label: 'a' })
    const fn = vi.fn()
    store.subscribe(fn)
    store.set({ count: 1 })
    expect(store.get()).toEqual({ count: 1, label: 'a' })
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('unsubscribe stops notifications', () => {
    const store = createStore({ count: 0 })
    const fn = vi.fn()
    const off = store.subscribe(fn)
    off()
    store.set({ count: 5 })
    expect(fn).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/app/store.test.ts`
Expected: FAIL — cannot resolve module.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/app/store.ts
export type Listener = () => void

export interface Store<T> {
  get(): T
  set(patch: Partial<T>): void
  subscribe(fn: Listener): () => void
}

export function createStore<T extends object>(initial: T): Store<T> {
  let state = initial
  const listeners = new Set<Listener>()
  return {
    get: () => state,
    set(patch) {
      state = { ...state, ...patch }
      for (const l of listeners) l()
    },
    subscribe(fn) {
      listeners.add(fn)
      return () => {
        listeners.delete(fn)
      }
    },
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/app/store.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/app/store.ts tests/app/store.test.ts
git commit -m "feat(app): tiny observable store"
```

---

## Task 9: Shell — load image, live binary preview, export `.poly`

**Files:**
- Create: `src/app/render/base-layer.ts`
- Create: `src/app/panels/toolbar.ts`
- Create: `src/app/main.ts`
- Create: `src/styles/app.css`
- Delete: `src/main-smoke.ts`

> DOM wiring — verified manually in the browser (no unit test). The empty graph from the engine stub still produces a valid (empty) `.poly`, proving the export pipe end to end.

- [ ] **Step 1: Create `src/app/render/base-layer.ts`**

```ts
import type { BinaryImage } from '../../core/image/threshold'
import type { RasterImage } from '../../core/image/raster'

export function drawImage(canvas: HTMLCanvasElement, img: RasterImage): void {
  canvas.width = img.width
  canvas.height = img.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.putImageData(new ImageData(img.data, img.width, img.height), 0, 0)
}

// Dim the source image and paint foreground pixels magenta for the live preview.
export function drawBinaryPreview(canvas: HTMLCanvasElement, src: RasterImage, bin: BinaryImage): void {
  canvas.width = bin.width
  canvas.height = bin.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const out = new Uint8ClampedArray(src.data.length)
  for (let i = 0; i < bin.data.length; i++) {
    if (bin.data[i]) {
      out[i * 4] = 226
      out[i * 4 + 1] = 0
      out[i * 4 + 2] = 116
      out[i * 4 + 3] = 255
    } else {
      out[i * 4] = src.data[i * 4] * 0.4
      out[i * 4 + 1] = src.data[i * 4 + 1] * 0.4
      out[i * 4 + 2] = src.data[i * 4 + 2] * 0.4
      out[i * 4 + 3] = 255
    }
  }
  ctx.putImageData(new ImageData(out, bin.width, bin.height), 0, 0)
}
```

- [ ] **Step 2: Create `src/app/panels/toolbar.ts`**

```ts
export interface ToolbarCallbacks {
  onFile(file: File): void
  onThreshold(lo: number, hi: number): void
  onExport(): void
}

export function mountToolbar(root: HTMLElement, cb: ToolbarCallbacks): void {
  root.innerHTML = `
    <input id="file" type="file" accept="image/*" />
    <label>Schwelle unten <input id="lo" type="range" min="0" max="255" value="0" /></label>
    <label>Schwelle oben <input id="hi" type="range" min="0" max="255" value="90" /></label>
    <button id="export">Export .poly</button>
  `
  const lo = root.querySelector<HTMLInputElement>('#lo')!
  const hi = root.querySelector<HTMLInputElement>('#hi')!
  root.querySelector<HTMLInputElement>('#file')!.addEventListener('change', (e) => {
    const f = (e.target as HTMLInputElement).files?.[0]
    if (f) cb.onFile(f)
  })
  const emit = () => cb.onThreshold(Number(lo.value), Number(hi.value))
  lo.addEventListener('input', emit)
  hi.addEventListener('input', emit)
  root.querySelector<HTMLButtonElement>('#export')!.addEventListener('click', () => cb.onExport())
}
```

- [ ] **Step 3: Create `src/app/main.ts`**

```ts
import { AlgorithmicEngine } from '../core/engine/algorithmic'
import { downscale, toGrayscale, type RasterImage } from '../core/image/raster'
import { binarize } from '../core/image/threshold'
import { type PLCGraph, emptyGraph } from '../core/plc/graph'
import { writePoly } from '../core/poly/write'
import { mountToolbar } from './panels/toolbar'
import { drawBinaryPreview, drawImage } from './render/base-layer'
import { createStore } from './store'

interface AppState {
  source: RasterImage | null
  lo: number
  hi: number
  graph: PLCGraph
}

const engine = new AlgorithmicEngine()
const store = createStore<AppState>({ source: null, lo: 0, hi: 90, graph: emptyGraph() })
const canvas = document.querySelector<HTMLCanvasElement>('#base')!

async function loadFile(file: File): Promise<void> {
  const bitmap = await createImageBitmap(file)
  const off = new OffscreenCanvas(bitmap.width, bitmap.height)
  const ctx = off.getContext('2d')!
  ctx.drawImage(bitmap, 0, 0)
  const raw = ctx.getImageData(0, 0, bitmap.width, bitmap.height)
  const source = downscale({ data: raw.data, width: raw.width, height: raw.height }, 1200)
  store.set({ source })
  drawImage(canvas, source)
}

function refreshPreview(): void {
  const { source, lo, hi } = store.get()
  if (!source) return
  const gray = toGrayscale(source)
  const bin = binarize(gray, source.width, source.height, lo, hi)
  drawBinaryPreview(canvas, source, bin)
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

mountToolbar(document.querySelector<HTMLElement>('#toolbar')!, {
  onFile: (f) => void loadFile(f),
  onThreshold: (lo, hi) => {
    store.set({ lo, hi })
    refreshPreview()
  },
  onExport: exportPoly,
})

// Paste + drag&drop image
window.addEventListener('paste', (e) => {
  const item = e.clipboardData?.items && [...e.clipboardData.items].find((i) => i.type.startsWith('image/'))
  const file = item?.getAsFile()
  if (file) void loadFile(file)
})
window.addEventListener('dragover', (e) => e.preventDefault())
window.addEventListener('drop', (e) => {
  e.preventDefault()
  const file = e.dataTransfer?.files?.[0]
  if (file) void loadFile(file)
})

store.subscribe(refreshPreview)
```

- [ ] **Step 4: Create `src/styles/app.css`**

```css
:root { color-scheme: light dark; font-family: system-ui, sans-serif; }
* { box-sizing: border-box; }
body { margin: 0; }
#app { display: grid; grid-template-columns: 1fr 280px; grid-template-rows: auto 1fr; height: 100vh; }
#toolbar { grid-column: 1 / 3; display: flex; gap: 1rem; align-items: center; padding: 0.5rem 1rem; border-bottom: 1px solid #ccc; flex-wrap: wrap; }
#stage { overflow: auto; display: grid; place-items: center; background: #1a1a1a; }
#base { max-width: 100%; max-height: 100%; image-rendering: pixelated; }
#sidebar { border-left: 1px solid #ccc; padding: 0.5rem; overflow: auto; }
button { cursor: pointer; }
```

- [ ] **Step 5: Delete the smoke stub**

```bash
git rm src/main-smoke.ts
```

- [ ] **Step 6: Manual verification in the browser**

Run: `npm run dev`
Then in the browser at the printed URL:
1. Load an image via the file picker (and separately test drag&drop and paste).
   Expected: the image appears on the canvas.
2. Drag the "Schwelle oben" slider.
   Expected: preview updates live — dark lines turn magenta, rest dims.
3. Click "Export .poly".
   Expected: a `gimod.poly` file downloads containing `0 2 0 0` / `0 0` / `0` / `0` (valid empty PLC — regions arrive in M2/M3).

- [ ] **Step 7: Verify the whole suite and types**

Run: `npm test`
Expected: PASS — all tests from Tasks 2–8 green.

Run: `npm run typecheck`
Expected: no errors.

Run: `npm run lint`
Expected: no errors.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat(app): shell with image load, live binary preview, .poly export"
```

---

## Task 10: GitHub Pages deploy workflow

**Files:**
- Create: `.github/workflows/deploy.yml`

- [ ] **Step 1: Create the workflow**

```yaml
name: Deploy to Pages
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: true
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: npm }
      - run: npm ci
      - run: npm test
      - run: npm run build
      - uses: actions/upload-pages-artifact@v3
        with: { path: dist }
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

- [ ] **Step 2: Commit**

```bash
git add .github/workflows/deploy.yml
git commit -m "ci: build, test, and deploy to GitHub Pages"
```

> Activation (one-time, by the repo owner): GitHub repo → Settings → Pages → Source = "GitHub Actions". Requires a remote named `origin` on GitHub; the workflow runs on push to `main`.

---

## Self-Review

**Spec coverage (Milestone 1 scope):**
- Vite/TS/Engine-iface/PLCGraph (spec §13.1) → Tasks 1, 2, 7. ✓
- Image load + downscale (§4, §13.2) → Tasks 4, 9. ✓
- Threshold shared band + live preview (§4, §13.3) → Tasks 5, 9. ✓
- `.poly` export, y-flip, scale (§4, §13.8) → Tasks 6, 9. ✓
- True interior point / X-Wing fix (§7, §14) → Task 3. ✓
- Two-canvas render lesson (§7, §14): base-layer module exists; the second overlay canvas is introduced in Milestone 4 with the actual graph overlay. Deferred by design, not a gap.
- Deployment (§12) → Task 10. ✓
- Deferred to later milestones (correctly out of M1 scope): mode switch, Material trace, Trennlinien pipeline, region list, reclassify, marker drag, node edit, save/load.

**Placeholder scan:** No TBD/TODO. The only intentional stub is `AlgorithmicEngine.extract` returning an empty graph (Task 7) — explicitly noted, tested, and filled in M2/M3.

**Type consistency:** `RasterImage` (raster.ts) and `BinaryImage` (threshold.ts) are the shared currency across raster → threshold → render → main; `PLCGraph`/`emptyGraph` flow graph → poly writer → engine → main; `ExtractParams { mode, tolerance }` matches the engine signature used in Task 7's test and main. `createStore<T>` generic matches `AppState`. All consistent.

---

## Subsequent milestones (each becomes its own plan file)

These are **not** placeholders for this plan — they are the roadmap; each gets a full TDD plan when we reach it.

- **Milestone 2 — Material branch:** `core/trace/contour.ts` (Moore-neighbor), `core/trace/rings-to-plc.ts`, wire `AlgorithmicEngine.extract('material')`, region overlay render. Output: image → traced regions → `.poly`.
- **Milestone 3 — Trennlinien branch:** `core/skeleton/zhang-suen.ts`, `skeleton/graph.ts` (RDP), `skeleton/snap.ts`, `skeleton/flood.ts`, wire `extract('trennlinien')`. Output: separator mode + background drop.
- **Milestone 4 — UI & editing:** overlay canvas (regions/edges/nodes/markers), region list (color/area/marker/hide/delete/reclassify), marker drag, scale-reference, manual node edit, project `core/project/io.ts` save/load. Output: full interactive tool.
