import { type RasterImage, downscale, toGrayscale } from '../core/image/raster'
import { binarize } from '../core/image/threshold'
import { type PLCGraph, emptyGraph } from '../core/plc/graph'
import { writePoly } from '../core/poly/write'
import { mountToolbar } from './panels/toolbar'
import { drawBinaryPreview } from './render/base-layer'
import { createStore } from './store'

interface AppState {
  source: RasterImage | null
  lo: number
  hi: number
  graph: PLCGraph
}

const store = createStore<AppState>({ source: null, lo: 0, hi: 90, graph: emptyGraph() })
const canvas = document.querySelector<HTMLCanvasElement>('#base')

function refreshPreview(): void {
  if (!canvas) return
  const { source, lo, hi } = store.get()
  if (!source) return
  const gray = toGrayscale(source)
  const bin = binarize(gray, source.width, source.height, lo, hi)
  drawBinaryPreview(canvas, source, bin)
}

async function loadFile(file: File): Promise<void> {
  const bitmap = await createImageBitmap(file)
  const off = new OffscreenCanvas(bitmap.width, bitmap.height)
  const ctx = off.getContext('2d')
  if (!ctx) return
  ctx.drawImage(bitmap, 0, 0)
  const raw = ctx.getImageData(0, 0, bitmap.width, bitmap.height)
  const source = downscale({ data: raw.data, width: raw.width, height: raw.height }, 1200)
  store.set({ source })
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

store.subscribe(refreshPreview)
