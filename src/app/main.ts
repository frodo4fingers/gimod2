import { AlgorithmicEngine } from '../core/engine/algorithmic'
import type { Mode } from '../core/engine/types'
import { type RasterImage, blankImage, downscale, toGrayscale } from '../core/image/raster'
import {
  colorSeams,
  denoiseLabels,
  dissolveEnclosedIslands,
  fillDarkPixels,
  quantizeColors,
} from '../core/image/segment'
import { type BinaryImage, binarize } from '../core/image/threshold'
import { type DrawVertex, addPolygon, addPolyline } from '../core/plc/authoring'
import {
  connectNodes,
  connectedComponent,
  deleteNode,
  deleteNodes,
  moveNode,
  splitEdge,
} from '../core/plc/edit'
import { type FaceResult, reconstructFaces } from '../core/plc/faces'
import { type PLCGraph, type RegionKind, emptyGraph } from '../core/plc/graph'
import { projectToSegment } from '../core/plc/interior-point'
import { writePoly } from '../core/poly/write'
import { type ProjectData, parseProject, serializeProject } from '../core/project/io'
import { createHistory } from './history'
import { type DrawPreview, type DrawTool, mountDraw } from './interact/draw'
import { type DragMarker, mountMarkerDrag } from './interact/marker-drag'
import { type EditEdge, type EditNode, mountNodeEdit } from './interact/node-edit'
import { mountObjectMove } from './interact/object-move'
import { type Pt, mountScaleRef } from './interact/scale-ref'
import { mountHelp } from './panels/help'
import { mountLoupe } from './panels/loupe'
import { type RegionRow, mountRegionList } from './panels/region-list'
import { type Tool, mountToolbar } from './panels/toolbar'
import { drawBackdrop, drawBinaryPreview } from './render/base-layer'
import { drawFacesView, regionColor } from './render/faces-view'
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
  drawTool: DrawTool // active tool while in draw mode
  circleSegments: number // vertex count for the circle tool
  rulersOn: boolean // axis rulers along the top/left edges (off by default)
  unit: string // measurement unit label for the scale and rulers (px/cm/m)
}

type InteractMode = 'select' | 'scale' | 'node' | 'draw' | 'move'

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
  drawTool: 'polygon',
  circleSegments: 48,
  rulersOn: false,
  unit: 'px',
})
const base = document.querySelector<HTMLCanvasElement>('#base')
const overlay = document.querySelector<HTMLCanvasElement>('#overlay')
const stack = document.querySelector<HTMLElement>('#canvas-stack')
const loupe = document.querySelector<HTMLCanvasElement>('#loupe')
const facesPane = document.querySelector<HTMLElement>('#faces-pane')
const facesCanvas = document.querySelector<HTMLCanvasElement>('#faces')
const emptyState = document.querySelector<HTMLElement>('#empty-state')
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
// In-progress drawn shape preview (draw mode), drawn on the overlay.
let drawPreview: DrawPreview | null = null
// Selected object in move mode (its component node ids): highlighted and Delete-able.
let moveSelection: Set<number> | null = null
// Undo/redo history of graph snapshots (structural edits only; continuous drags excluded).
const history = createHistory<PLCGraph>()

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
    for (const r of graph.regions) facesColors.set(r.id, regionColor(r.id))
    facesGraph = graph
  }
  const segments = graph.edges.flatMap((e) => {
    const a = graph.nodes[e.n1]
    const b = graph.nodes[e.n2]
    return a && b ? [{ ax: a.x, ay: a.y, bx: b.x, by: b.y }] : []
  })
  drawFacesView(facesCanvas, facesData.faces, graph.regions, source.width, source.height, {
    colors: facesColors,
    issues: new Set(facesData.issues.map((i) => i.regionId)),
    hidden: st.hidden,
    segments,
  })
}

// The single active canvas tool for the toolbar highlight: the draw tool while drawing,
// else the interaction mode (scale has its own labelled button, so it maps to null).
function activeTool(st: AppState): Tool | null {
  if (st.interactMode === 'draw') return st.drawTool
  if (st.interactMode === 'select' || st.interactMode === 'node' || st.interactMode === 'move') {
    return st.interactMode
  }
  return null
}

function render(): void {
  const st = store.get()
  regionList?.update(buildRows())
  toolbar?.setScale(st.scale, st.interactMode === 'scale')
  toolbar?.setActiveTool(activeTool(st))
  toolbar?.setLoupe(st.loupeOn)
  toolbar?.setFaces(st.facesView)
  toolbar?.setRulers(st.rulersOn)
  renderFaces(st)
  const { source } = st
  if (emptyState) emptyState.hidden = !!source
  stack?.classList.toggle('drawing', st.interactMode === 'draw')
  stack?.classList.toggle('moving', st.interactMode === 'move')
  if (!source || !base) return
  const key = `${st.mode}:${st.lo}:${st.hi}:${st.interactMode === 'draw' ? 'draw' : 'mask'}`
  if (source !== baseSource || key !== baseKey) {
    if (st.interactMode === 'draw') {
      drawBackdrop(base, source)
    } else {
      const bin = currentMask()
      if (bin) drawBinaryPreview(base, source, bin)
    }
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
      draw: drawPreview,
      rulers: st.rulersOn ? { scale: st.scale, unit: st.unit } : null,
      moveSel: st.interactMode === 'move' ? moveSelection : null,
    })
  }
}

// Structural graph edits route through here so Ctrl+Z can undo them: a snapshot of the
// current graph is pushed before the change is applied.
function commitGraph(next: PLCGraph): void {
  history.push(store.get().graph)
  store.set({ graph: next })
}
// A drag (marker / node / whole-object move) collapses into one undo step: snapshot once at
// the first move of the gesture, then update live. `moveDirty` resets on pointerup (below).
let moveDirty = false
function liveMove(next: PLCGraph): void {
  if (!moveDirty) {
    history.push(store.get().graph)
    moveDirty = true
  }
  store.set({ graph: next })
}
window.addEventListener('pointerup', () => {
  moveDirty = false
})
function undo(): void {
  const prev = history.undo(store.get().graph)
  if (prev) store.set({ graph: prev, selection: null, nodeSelection: null })
}
function redo(): void {
  const next = history.redo()
  if (next) store.set({ graph: next })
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
      onTool: (tool) => {
        moveSelection = null
        if (tool === 'select' || tool === 'node' || tool === 'move') {
          store.set({ interactMode: tool, nodeSelection: null })
        } else {
          store.set({ interactMode: 'draw', drawTool: tool })
        }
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
      onNewDrawing: () => {
        store.set({
          source: blankImage(1200, 900),
          graph: emptyGraph(),
          selection: null,
          nodeSelection: null,
          hidden: new Set(),
          interactMode: 'draw',
          drawTool: 'polygon',
        })
      },
      onCircleSegments: (circleSegments) => store.set({ circleSegments }),
      onRulers: () => store.set({ rulersOn: !store.get().rulersOn }),
      onUnit: (unit) => store.set({ unit }),
      onUndo: undo,
      onRedo: redo,
    })
  : null

function setMarker(id: number, marker: number): void {
  const { graph } = store.get()
  commitGraph({ ...graph, regions: graph.regions.map((r) => (r.id === id ? { ...r, marker } : r)) })
}
function setKind(id: number, kind: RegionKind): void {
  const { graph } = store.get()
  commitGraph({ ...graph, regions: graph.regions.map((r) => (r.id === id ? { ...r, kind } : r)) })
}
function toggleHide(id: number): void {
  const hidden = new Set(store.get().hidden)
  if (hidden.has(id)) hidden.delete(id)
  else hidden.add(id)
  store.set({ hidden })
}
function deleteRegion(id: number): void {
  const { graph } = store.get()
  commitGraph({ ...graph, regions: graph.regions.filter((r) => r.id !== id) })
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
  const { graph } = store.get()
  liveMove({ ...graph, regions: graph.regions.map((r) => (r.id === id ? { ...r, x, y } : r)) })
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
  commitGraph(splitEdge(store.get().graph, edgeId, x, y))
  return newId
}

// --- Whole-object move (interactMode 'move') ---
let moveSession: {
  startNodes: Map<number, { x: number; y: number }>
  startMarkers: Map<number, { x: number; y: number }>
  p0: { x: number; y: number }
} | null = null

// Even-odd ray cast over a set of segments: true when (px,py) is enclosed by them. Decides
// which region markers sit inside a moved / deleted object, not merely inside its bbox.
function insideEdges(
  px: number,
  py: number,
  segs: ReadonlyArray<{ ax: number; ay: number; bx: number; by: number }>,
): boolean {
  let inside = false
  for (const s of segs) {
    if (s.ay > py !== s.by > py) {
      const x = s.ax + ((py - s.ay) / (s.by - s.ay)) * (s.bx - s.ax)
      if (px < x) inside = !inside
    }
  }
  return inside
}

// The segments of `g` whose endpoints are both in the component `ids`.
function componentEdges(
  g: PLCGraph,
  ids: ReadonlySet<number>,
): { ax: number; ay: number; bx: number; by: number }[] {
  return g.edges.flatMap((e) => {
    if (!ids.has(e.n1) || !ids.has(e.n2)) return []
    const a = g.nodes[e.n1]
    const b = g.nodes[e.n2]
    return a && b ? [{ ax: a.x, ay: a.y, bx: b.x, by: b.y }] : []
  })
}

// Seed node under the pointer: the nearest node, else the first endpoint of the nearest edge.
function objectHit(p: { x: number; y: number }): number | null {
  const { graph } = store.get()
  const r = hitRadius()
  let best: number | null = null
  let bestD = r * r
  for (const n of graph.nodes) {
    const d = (n.x - p.x) ** 2 + (n.y - p.y) ** 2
    if (d <= bestD) {
      bestD = d
      best = n.id
    }
  }
  if (best !== null) return best
  bestD = r * r
  for (const e of graph.edges) {
    const a = graph.nodes[e.n1]
    const b = graph.nodes[e.n2]
    if (!a || !b) continue
    const pr = projectToSegment(p.x, p.y, a.x, a.y, b.x, b.y)
    if (pr.d2 <= bestD) {
      bestD = pr.d2
      best = e.n1
    }
  }
  return best
}

function objectGrab(seed: number, at: { x: number; y: number }): void {
  const { graph } = store.get()
  const ids = connectedComponent(graph, seed)
  moveSelection = ids
  const startNodes = new Map<number, { x: number; y: number }>()
  for (const id of ids) {
    const n = graph.nodes[id]
    if (n) startNodes.set(id, { x: n.x, y: n.y })
  }
  // Only markers geometrically inside the object (not merely in its bbox) ride along.
  const segs = componentEdges(graph, ids)
  const startMarkers = new Map<number, { x: number; y: number }>()
  for (const rgn of graph.regions) {
    if (insideEdges(rgn.x, rgn.y, segs)) startMarkers.set(rgn.id, { x: rgn.x, y: rgn.y })
  }
  moveSession = { startNodes, startMarkers, p0: at }
  history.push(graph) // one undo entry per object move
  render() // show the selection highlight immediately (even without a drag)
}

function objectDrag(at: { x: number; y: number }): void {
  const sess = moveSession
  if (!sess) return
  const dx = at.x - sess.p0.x
  const dy = at.y - sess.p0.y
  const { graph } = store.get()
  const nodes = graph.nodes.map((n) => {
    const s = sess.startNodes.get(n.id)
    return s ? { ...n, x: s.x + dx, y: s.y + dy } : n
  })
  const regions = graph.regions.map((rgn) => {
    const s = sess.startMarkers.get(rgn.id)
    return s ? { ...rgn, x: s.x + dx, y: s.y + dy } : rgn
  })
  store.set({ graph: { ...graph, nodes, regions } })
}

function objectRelease(): void {
  moveSession = null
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
    onMove: (id, x, y) => liveMove(moveNode(store.get().graph, id, x, y)),
    onSplit: splitEdgeAt,
    onConnect: (a, b) => commitGraph(connectNodes(store.get().graph, a, b)),
    onConnectPreview: (seg) => {
      connectPreview = seg
      render()
    },
  })
  mountDraw(stack, {
    base,
    enabled: () => store.get().interactMode === 'draw',
    tool: () => store.get().drawTool,
    circleSegments: () => store.get().circleSegments,
    nodes: () => store.get().graph.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y })),
    edges: editEdges,
    hitRadius,
    onPreview: (p) => {
      drawPreview = p
      render()
    },
    onCommit: (verts: DrawVertex[], opts) => {
      drawPreview = null
      const g = store.get().graph
      const next = opts.closed
        ? addPolygon(g, verts, { snapTol: opts.snapTol })
        : addPolyline(g, verts, { snapTol: opts.snapTol })
      commitGraph(next)
    },
  })
  mountObjectMove(stack, {
    base,
    enabled: () => store.get().interactMode === 'move',
    hit: objectHit,
    onGrab: objectGrab,
    onDrag: objectDrag,
    onRelease: objectRelease,
    onEmpty: () => {
      moveSelection = null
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
  commitGraph(deleteNode(store.get().graph, id))
  store.set({ nodeSelection: null })
})

// Delete the selected object (whole connected shape + its interior markers) in move mode.
window.addEventListener('keydown', (e) => {
  if (store.get().interactMode !== 'move') return
  if (e.key !== 'Delete' && e.key !== 'Backspace') return
  if ((e.target as HTMLElement)?.closest('input, select, textarea')) return
  const sel = moveSelection
  if (!sel || sel.size === 0) return
  e.preventDefault()
  const g = store.get().graph
  const segs = componentEdges(g, sel)
  const regions = g.regions.filter((r) => !insideEdges(r.x, r.y, segs))
  commitGraph({ ...deleteNodes(g, sel), regions })
  moveSelection = null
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

// Ctrl/Cmd+Z undoes the last structural edit; add Shift to redo. Ignored while typing.
window.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return
  if ((e.target as HTMLElement)?.closest('input, select, textarea')) return
  e.preventDefault()
  if (e.shiftKey) redo()
  else undo()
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

// Empty-state call-to-action (shown when there is no image/canvas yet).
document.querySelector<HTMLButtonElement>('#empty-new')?.addEventListener('click', () => {
  store.set({ source: blankImage(1200, 900), interactMode: 'draw', drawTool: 'polygon' })
})
document.querySelector<HTMLInputElement>('#empty-file')?.addEventListener('change', (e) => {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (f) void loadFile(f)
})

window.addEventListener('paste', handlePasteImage)
window.addEventListener('dragover', (e) => e.preventDefault())
window.addEventListener('drop', (e) => {
  e.preventDefault()
  const file = e.dataTransfer?.files?.[0]
  if (file) void loadFile(file)
})

store.subscribe(render)
render() // initial paint so the empty-state call-to-action shows before any image loads
