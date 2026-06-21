import { AlgorithmicEngine } from '../core/engine/algorithmic'
import type { Mode } from '../core/engine/types'
import { type RasterImage, downscale, toGrayscale } from '../core/image/raster'
import {
  colorSeams,
  denoiseLabels,
  dissolveEnclosedIslands,
  fillDarkPixels,
  quantizeColors,
} from '../core/image/segment'
import { type BinaryImage, binarize } from '../core/image/threshold'
import { type PLCGraph, emptyGraph } from '../core/plc/graph'
import { writePoly } from '../core/poly/write'
import { mountLoupe } from './panels/loupe'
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
  selection: number | null // selected region id, or null
  hidden: Set<number> // region ids hidden from the overlay (UI-only, not in the graph)
  scale: number // px -> export unit (e.g. metres); 1 until a scale reference is set
}

const engine = new AlgorithmicEngine()
const store = createStore<AppState>({
  source: null,
  lo: 0,
  hi: 90,
  mode: 'trennlinien',
  graph: emptyGraph(),
  selection: null,
  hidden: new Set(),
  scale: 1,
})
const base = document.querySelector<HTMLCanvasElement>('#base')
const overlay = document.querySelector<HTMLCanvasElement>('#overlay')
const stack = document.querySelector<HTMLElement>('#canvas-stack')
const loupe = document.querySelector<HTMLCanvasElement>('#loupe')
if (stack && base && overlay && loupe) mountLoupe({ stack, base, overlay, loupe })

// Near-black threshold for separator/fault/text marks on a geological map. Pixels darker
// than this on every channel are pulled out of the fill palette and reabsorbed into the
// nearest layer, so a black line between two fills becomes one centreline boundary.
const DARK_CUTOFF = 80

// Quantise → drop dark marks → reabsorb them into the nearest fill → denoise speckle.
// The one source of truth for both the live preview and the traced PLC.
function colorLabels(source: RasterImage) {
  const quant = fillDarkPixels(quantizeColors(source, 0.005, 30, DARK_CUTOFF))
  return dissolveEnclosedIslands(denoiseLabels(quant))
}

function currentMask(): BinaryImage | null {
  const { source, lo, hi, mode } = store.get()
  if (!source) return null
  if (mode === 'trennlinien') return colorSeams(colorLabels(source))
  const gray = toGrayscale(source)
  return binarize(gray, source.width, source.height, lo, hi)
}

function render(): void {
  const { source, graph } = store.get()
  if (!source || !base) return
  const bin = currentMask()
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
  const bin = currentMask()
  if (!bin) return
  const { source, mode } = store.get()
  // For trennlinien, trace regions off the colour label map directly (crack-lattice
  // boundaries don't shatter thin layers the way the seam-mask/skeleton path does).
  const labels = source && mode === 'trennlinien' ? colorLabels(source) : undefined
  store.set({ graph: engine.extract(bin, { mode, tolerance: 3, labels }) })
}

function exportPoly(): void {
  const { source, graph, scale } = store.get()
  const text = writePoly(graph, { height: source?.height ?? 0, flipY: true, scale })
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
