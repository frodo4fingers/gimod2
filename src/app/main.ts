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
import { connectNodes, deleteNode, moveNode, splitEdge } from '../core/plc/edit'
import { type FaceResult, reconstructFaces } from '../core/plc/faces'
import { type PLCGraph, type RegionKind, emptyGraph } from '../core/plc/graph'
import { writePoly } from '../core/poly/write'
import { type ProjectData, parseProject, serializeProject } from '../core/project/io'
import { type DragMarker, mountMarkerDrag } from './interact/marker-drag'
import { type EditEdge, type EditNode, mountNodeEdit } from './interact/node-edit'
import { type Pt, mountScaleRef } from './interact/scale-ref'
import { mountHelp } from './panels/help'
import { mountLoupe } from './panels/loupe'
import { type RegionRow, mountRegionList } from './panels/region-list'
import { mountToolbar } from './panels/toolbar'
import { drawBinaryPreview } from './render/base-layer'
import { drawFacesView } from './render/faces-view'
import { drawOverlay } from './render/overlay'
import { createStore } from './store'

interface AppState {
  source: RasterImage | null
  lo: number
  hi: number
  mode: Mode
  graph: PLCGraph
  selection: number | null // selected region id, or null
  hover: number | null // region id hovered in the sidebar list (lit up on the canvas)
  nodeSelection: number | null // selected node id (node-edit mode), or null
  hidden: Set<number> // region ids hidden from the overlay (UI-only, not in the graph)
  scale: number // px -> export unit (e.g. metres); 1 until a scale reference is set
  interactMode: InteractMode // which canvas gesture is active
  loupeOn: boolean // magnifier loupe visibility (off by default)
  facesView: boolean // live polygon (face) view below the image (off by default)
}

type InteractMode = 'select' | 'scale' | 'node'

const engine = new AlgorithmicEngine()
const store = createStore<AppState>({
  source: null,
  lo: 0,
  hi: 90,
  mode: 'separator',
  graph: emptyGraph(),
  selection: null,
  hover: null,
  nodeSelection: null,
  hidden: new Set(),
  scale: 1,
  interactMode: 'select',
  loupeOn: false,
  facesView: false,
})
const base = document.querySelector<HTMLCanvasElement>('#base')
const overlay = document.querySelector<HTMLCanvasElement>('#overlay')
const stack = document.querySelector<HTMLElement>('#canvas-stack')
const loupe = document.querySelector<HTMLCanvasElement>('#loupe')
const facesPane = document.querySelector<HTMLElement>('#faces-pane')
const facesCanvas = document.querySelector<HTMLCanvasElement>('#faces')
if (stack && base && overlay && loupe) {
  mountLoupe({ stack, base, overlay, loupe, enabled: () => store.get().loupeOn })
}
const help = mountHelp()

// Assigned once mounted below; render() (defined earlier) updates them.
let regionList: ReturnType<typeof mountRegionList> | null = null
let toolbar: ReturnType<typeof mountToolbar> | null = null
// In-progress scale-reference segment, drawn on the overlay while being dragged out.
let scalePreview: { a: Pt; b: Pt } | null = null
// In-progress connect-edge rubber-band (node-edit shift-drag), drawn on the overlay.
let connectPreview: { a: Pt; b: Pt } | null = null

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
  if (mode === 'separator') return colorSeams(colorLabels(source))
  const gray = toGrayscale(source)
  return binarize(gray, source.width, source.height, lo, hi)
}

// CSS colour of the source pixel under a marker, for the region-list swatch.
function colorAt(source: RasterImage, x: number, y: number): string {
  const px = Math.min(source.width - 1, Math.max(0, Math.floor(x)))
  const py = Math.min(source.height - 1, Math.max(0, Math.floor(y)))
  const i = (py * source.width + px) * 4
  return `rgb(${source.data[i]}, ${source.data[i + 1]}, ${source.data[i + 2]})`
}

function buildRows(): RegionRow[] {
  const { source, graph, selection, hidden } = store.get()
  if (!source) return []
  return graph.regions.map((r) => ({
    id: r.id,
    marker: r.marker,
    kind: r.kind,
    x: r.x,
    y: r.y,
    color: colorAt(source, r.x, r.y),
    hidden: hidden.has(r.id),
    selected: r.id === selection,
  }))
}

// The base preview (colour pipeline → mask composite) is expensive, so it is only
// recomputed when an input that affects it changes (image, mode, thresholds). Edits like
// marker drags change only the graph and redraw the cheap overlay, leaving the base alone.
let baseSource: RasterImage | null = null
let baseKey = ''

// Reconstructed faces are cached on the graph reference: edits create a new graph object
// (immutable store), so a changed reference is exactly when the polygons must be re-traced.
let facesGraph: PLCGraph | null = null
let facesData: FaceResult = { faces: [], issues: [] }
let facesColors = new Map<number, string>()
function renderFaces(st: AppState): void {
  if (!facesPane) return
  facesPane.hidden = !st.facesView
  const { source, graph } = st
  if (!st.facesView || !source || !facesCanvas) return
  if (graph !== facesGraph) {
    facesData = reconstructFaces(graph)
    facesColors = new Map<number, string>()
    for (const r of graph.regions) facesColors.set(r.id, colorAt(source, r.x, r.y))
    facesGraph = graph
  }
  drawFacesView(facesCanvas, facesData.faces, graph.regions, source.width, source.height, {
    colors: facesColors,
    issues: new Set(facesData.issues.map((i) => i.regionId)),
    hidden: st.hidden,
  })
}

function render(): void {
  const st = store.get()
  regionList?.update(buildRows())
  toolbar?.setScale(st.scale, st.interactMode === 'scale')
  toolbar?.setNodeMode(st.interactMode === 'node')
  toolbar?.setLoupe(st.loupeOn)
  toolbar?.setFaces(st.facesView)
  renderFaces(st)
  const { source } = st
  if (!source || !base) return
  const key = `${st.mode}:${st.lo}:${st.hi}`
  if (source !== baseSource || key !== baseKey) {
    const bin = currentMask()
    if (bin) drawBinaryPreview(base, source, bin)
    baseSource = source
    baseKey = key
  }
  if (overlay) {
    drawOverlay(overlay, st.graph, source.width, source.height, {
      hidden: st.hidden,
      selection: st.selection,
      hover: st.hover,
      nodeSelection: st.interactMode === 'node' ? st.nodeSelection : null,
      scaleSeg: scalePreview,
      connectSeg: connectPreview,
    })
  }
}

// Immutably replace the regions array (edits never mutate the stored graph in place).
function setRegions(map: (regions: PLCGraph['regions']) => PLCGraph['regions']): void {
  const { graph } = store.get()
  store.set({ graph: { ...graph, regions: map(graph.regions) } })
}

async function loadFile(file: File): Promise<void> {
  try {
    const bitmap = await createImageBitmap(file)
    const off = new OffscreenCanvas(bitmap.width, bitmap.height)
    const ctx = off.getContext('2d')
    if (!ctx) return
    ctx.drawImage(bitmap, 0, 0)
    const raw = ctx.getImageData(0, 0, bitmap.width, bitmap.height)
    const source = downscale({ data: raw.data, width: raw.width, height: raw.height }, 1200)
    store.set({
      source,
      graph: emptyGraph(),
      selection: null,
      nodeSelection: null,
      hidden: new Set(),
    })
  } catch {
    window.alert('Could not load image — please choose a valid image file.')
  }
}

function runExtract(): void {
  if (!store.get().source) {
    window.alert('Load an image first.')
    return
  }
  const bin = currentMask()
  if (!bin) return
  const { source, mode } = store.get()
  // For separator-line mode, trace regions off the colour label map directly (crack-
  // lattice boundaries don't shatter thin layers the way the seam-mask/skeleton path does).
  const labels = source && mode === 'separator' ? colorLabels(source) : undefined
  store.set({ graph: engine.extract(bin, { mode, tolerance: 3, labels }) })
}

function downloadText(text: string, name: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

function exportPoly(): void {
  const { source, graph, scale } = store.get()
  if (graph.regions.every((r) => r.kind !== 'region')) {
    window.alert('No regions to export. Run Detect first, or keep some regions.')
    return
  }
  const text = writePoly(graph, { height: source?.height ?? 0, flipY: true, scale })
  downloadText(text, 'gimod.poly', 'text/plain')
}

// Encode the (already downscaled) source to a PNG data URL for embedding in a project.
function sourceToDataURL(source: RasterImage): string {
  const c = document.createElement('canvas')
  c.width = source.width
  c.height = source.height
  const ctx = c.getContext('2d')
  if (!ctx) return ''
  const pixels = new Uint8ClampedArray(source.data)
  ctx.putImageData(new ImageData(pixels, source.width, source.height), 0, 0)
  return c.toDataURL('image/png')
}

async function dataURLToSource(url: string): Promise<RasterImage | null> {
  const bitmap = await createImageBitmap(await (await fetch(url)).blob())
  const off = new OffscreenCanvas(bitmap.width, bitmap.height)
  const ctx = off.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(bitmap, 0, 0)
  const raw = ctx.getImageData(0, 0, bitmap.width, bitmap.height)
  return { data: raw.data, width: raw.width, height: raw.height }
}

function saveProject(): void {
  const { source, graph, scale, mode, lo, hi } = store.get()
  const data: ProjectData = {
    version: 1,
    mode,
    lo,
    hi,
    scale,
    image: source ? sourceToDataURL(source) : null,
    graph,
  }
  downloadText(serializeProject(data), 'project.gimod.json', 'application/json')
}

async function loadProject(file: File): Promise<void> {
  let data: ProjectData
  try {
    data = parseProject(await file.text())
  } catch (err) {
    window.alert(`Could not load project: ${(err as Error).message}`)
    return
  }
  const source = data.image ? await dataURLToSource(data.image) : null
  store.set({
    source,
    graph: data.graph,
    scale: data.scale,
    mode: data.mode,
    lo: data.lo,
    hi: data.hi,
    selection: null,
    nodeSelection: null,
    hidden: new Set(),
    interactMode: 'select',
  })
}

const toolbarRoot = document.querySelector<HTMLElement>('#toolbar')
toolbar = toolbarRoot
  ? mountToolbar(toolbarRoot, {
      onFile: (f) => void loadFile(f),
      onThreshold: (lo, hi) => store.set({ lo, hi }),
      onMode: (mode) => store.set({ mode }),
      onExtract: runExtract,
      onExport: exportPoly,
      onScaleMode: () => {
        const next = store.get().interactMode === 'scale' ? 'select' : 'scale'
        store.set({ interactMode: next })
      },
      onScaleReset: () => store.set({ scale: 1 }),
      onNodeMode: () => {
        const next = store.get().interactMode === 'node' ? 'select' : 'node'
        store.set({ interactMode: next, nodeSelection: null })
      },
      onLoupe: () => {
        const loupeOn = !store.get().loupeOn
        if (!loupeOn) loupe?.classList.remove('visible')
        store.set({ loupeOn })
      },
      onFaces: () => store.set({ facesView: !store.get().facesView }),
      onSave: saveProject,
      onLoadProject: (f) => void loadProject(f),
      onHelp: () => help.toggle(),
    })
  : null

function setMarker(id: number, marker: number): void {
  setRegions((rs) => rs.map((r) => (r.id === id ? { ...r, marker } : r)))
}
function setKind(id: number, kind: RegionKind): void {
  setRegions((rs) => rs.map((r) => (r.id === id ? { ...r, kind } : r)))
}
function toggleHide(id: number): void {
  const hidden = new Set(store.get().hidden)
  if (hidden.has(id)) hidden.delete(id)
  else hidden.add(id)
  store.set({ hidden })
}
function deleteRegion(id: number): void {
  setRegions((rs) => rs.filter((r) => r.id !== id))
  if (store.get().selection === id) store.set({ selection: null })
}

const sidebar = document.querySelector<HTMLElement>('#sidebar')
regionList = sidebar
  ? mountRegionList(sidebar, {
      onSelect: (id) => store.set({ selection: id }),
      onHover: (id) => store.set({ hover: id }),
      onMarker: setMarker,
      onKind: setKind,
      onToggleHide: toggleHide,
      onDelete: deleteRegion,
    })
  : null

// Pickable markers (visible, non-background) and the pick/hit radius in image px.
function pickableMarkers(): DragMarker[] {
  const { graph, hidden } = store.get()
  return graph.regions
    .filter((r) => r.kind !== 'background' && !hidden.has(r.id))
    .map((r) => ({ id: r.id, x: r.x, y: r.y }))
}
function hitRadius(): number {
  const { source } = store.get()
  if (!source) return 5
  return Math.max(1, Math.round(Math.max(source.width, source.height) / 400)) * 5
}
function moveRegion(id: number, x: number, y: number): void {
  setRegions((rs) => rs.map((r) => (r.id === id ? { ...r, x, y } : r)))
}

// --- Manual node/edge editing (interactMode 'node') ---
function editNodes(): EditNode[] {
  return store.get().graph.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y }))
}
function editEdges(): EditEdge[] {
  const { nodes, edges } = store.get().graph
  return edges.flatMap((e) => {
    const a = nodes[e.n1]
    const b = nodes[e.n2]
    return a && b ? [{ id: e.id, ax: a.x, ay: a.y, bx: b.x, by: b.y }] : []
  })
}
function splitEdgeAt(edgeId: number, x: number, y: number): number | null {
  const newId = store.get().graph.nodes.length // appended node's id
  store.set({ graph: splitEdge(store.get().graph, edgeId, x, y) })
  return newId
}
if (stack && base) {
  mountMarkerDrag(stack, {
    base,
    enabled: () => store.get().interactMode === 'select',
    markers: pickableMarkers,
    hitRadius,
    onSelect: (id) => store.set({ selection: id }),
    onMove: moveRegion,
  })
  mountScaleRef(stack, {
    base,
    enabled: () => store.get().interactMode === 'scale',
    onPreview: (a, b) => {
      scalePreview = a && b ? { a, b } : null
      render()
    },
    onMeasure: measureScale,
  })
  mountNodeEdit(stack, {
    base,
    enabled: () => store.get().interactMode === 'node',
    nodes: editNodes,
    edges: editEdges,
    hitRadius,
    onSelect: (id) => store.set({ nodeSelection: id }),
    onMove: (id, x, y) => store.set({ graph: moveNode(store.get().graph, id, x, y) }),
    onSplit: splitEdgeAt,
    onConnect: (a, b) => store.set({ graph: connectNodes(store.get().graph, a, b) }),
    onConnectPreview: (seg) => {
      connectPreview = seg
      render()
    },
  })
}

// Delete the selected node (and its incident edges) with Delete/Backspace while editing.
window.addEventListener('keydown', (e) => {
  if (store.get().interactMode !== 'node') return
  if (e.key !== 'Delete' && e.key !== 'Backspace') return
  const id = store.get().nodeSelection
  if (id === null) return
  e.preventDefault()
  store.set({ graph: deleteNode(store.get().graph, id), nodeSelection: null })
})

// Up/Down arrows step the region selection through the list (once a region is selected),
// unless focus is in a form control so typing in the marker field still works.
window.addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
  if ((e.target as HTMLElement)?.closest('input, select, textarea')) return
  const { graph, selection } = store.get()
  const ids = graph.regions.map((r) => r.id)
  if (selection === null || ids.length === 0) return
  const i = ids.indexOf(selection)
  if (i < 0) return
  e.preventDefault()
  const n = ids.length
  const next = e.key === 'ArrowDown' ? ids[(i + 1) % n] : ids[(i - 1 + n) % n]
  store.set({ selection: next })
})

// Prompt for the real length of the drawn segment and store the px -> unit scale.
function measureScale(a: Pt, b: Pt): void {
  const pxDist = Math.hypot(b.x - a.x, b.y - a.y)
  store.set({ interactMode: 'select' })
  if (pxDist < 1) return
  const input = window.prompt(`Segment = ${pxDist.toFixed(1)} px.\nReal length (e.g. metres)?`)
  if (input === null) return
  const len = Number.parseFloat(input.replace(',', '.'))
  if (Number.isFinite(len) && len > 0) store.set({ scale: len / pxDist })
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
