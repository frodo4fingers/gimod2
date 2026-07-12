import type { Mode } from '../../core/engine/types'
import type { DrawTool } from '../interact/draw'

export interface ToolbarCallbacks {
  onFile(file: File): void
  onThreshold(lo: number, hi: number): void
  onMode(mode: Mode): void
  onExtract(): void
  onExport(): void
  onScaleMode(): void // toggle the scale-reference gesture
  onScaleReset(): void // reset scale back to 1 px = 1 unit
  onNodeMode(): void // toggle manual node/edge editing
  onLoupe(): void // toggle the magnifier loupe
  onFaces(): void // toggle the live polygon (face) view
  onSave(): void // download the project json
  onLoadProject(file: File): void // open a saved project
  onHelp(): void // open the help cheat sheet
  onNewDrawing(): void // start a blank canvas to draw on
  onDraw(): void // toggle manual drawing mode
  onDrawTool(tool: DrawTool): void // pick the active drawing tool
  onCircleSegments(n: number): void // set the vertex count for the circle tool
  onMove(): void // toggle whole-object move mode
  onRulers(): void // toggle the axis rulers
  onUndo(): void
  onRedo(): void
}

export interface ToolbarHandle {
  setScale(scale: number, active: boolean): void
  setNodeMode(active: boolean): void
  setLoupe(active: boolean): void
  setFaces(active: boolean): void
  setDraw(active: boolean): void
  setDrawTool(tool: DrawTool): void
  setMove(active: boolean): void
  setRulers(active: boolean): void
}

export function mountToolbar(root: HTMLElement, cb: ToolbarCallbacks): ToolbarHandle {
  root.innerHTML = `
    <div class="tb-group">
      <input id="file" type="file" accept="image/*" title="Load a coloured map image (or paste / drop one)" />
    </div>
    <div class="tb-group">
      <select id="mode" title="Detection mode">
        <option value="separator">Separator lines (geological)</option>
        <option value="material" disabled>Material (parked)</option>
      </select>
      <label class="tb-range" title="Material mode: darkest pixel kept as foreground">Low <input id="lo" type="range" min="0" max="255" value="0" /></label>
      <label class="tb-range" title="Material mode: brightest pixel kept as foreground">High <input id="hi" type="range" min="0" max="255" value="90" /></label>
    </div>
    <div class="tb-group">
      <button id="extract" type="button" class="primary" title="Detect regions and place one marker per area">Detect</button>
    </div>
    <div class="tb-group">
      <button id="scale" type="button" title="Drag a segment of known length to set the real-world scale">Set scale</button>
      <span id="scale-readout">1 px = 1 unit</span>
      <button id="scale-reset" type="button" class="icon" title="Reset scale to 1 px = 1 unit">↺</button>
    </div>
    <div class="tb-group">
      <button id="nodeedit" type="button" title="Edit boundary nodes: drag to move, click an edge to split, shift-drag to connect, Delete to remove">Edit nodes</button>
      <button id="objmove" type="button" title="Move a whole shape: drag any part of it to reposition the object">Move</button>
      <button id="undo" type="button" class="icon" title="Undo (Ctrl/⌘ Z)">↶</button>
      <button id="redo" type="button" class="icon" title="Redo (Ctrl/⌘ Shift Z)">↷</button>
    </div>
    <div class="tb-group">
      <button id="loupe-toggle" type="button" title="Toggle a magnifier loupe that follows the cursor">Loupe</button>
      <button id="faces-toggle" type="button" title="Toggle the live polygon view below the image">Polygons</button>
      <button id="ruler-toggle" type="button" title="Toggle rulers along the top and left edges">Ruler</button>
    </div>
    <div class="tb-group">
      <button id="newdraw" type="button" title="Start a blank canvas to draw on">New drawing</button>
      <button id="draw" type="button" title="Draw regions by hand: polygon, freehand, rectangle, circle">Draw</button>
      <span id="draw-tools" class="tb-tools" role="group" aria-label="Drawing tool" hidden>
        <button id="tool-polygon" type="button" class="icon" title="Polygon: click each vertex, close on the first point / Enter / double-click"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><polygon points="8 2 13.7 6.3 11.5 13 4.5 13 2.3 6.3" /></svg></button>
        <button id="tool-polyline" type="button" class="icon" title="Polyline: click vertices for an open chain; Enter or double-click to finish"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="2 12 6 5 10 11 14 4" /></svg></button>
        <button id="tool-freehand" type="button" class="icon" title="Freehand: drag to sketch a shape (kept exactly as drawn)"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12c2-5 4-5 6-2s4-2 6-5" /></svg></button>
        <button id="tool-rect" type="button" class="icon" title="Rectangle: drag corner to corner"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="3.5" width="11" height="9" rx="1" /></svg></button>
        <button id="tool-circle" type="button" class="icon" title="Circle: drag centre to radius"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="8" cy="8" r="5.5" /></svg></button>
      </span>
      <label class="tb-sides" id="circle-sides-wrap" title="Number of vertices in a drawn circle" hidden>sides <input id="circle-sides" type="number" min="3" max="240" value="48" /></label>
    </div>
    <div class="tb-group">
      <button id="export" type="button" title="Export the Triangle .poly geometry file">Export .poly</button>
      <button id="save" type="button" title="Save the project (image + geometry + scale) as JSON">Save project</button>
      <label class="load-project" title="Open a saved .gimod.json project">Load project<input id="loadproj" type="file" accept=".json,application/json" hidden /></label>
    </div>
    <div class="tb-spacer"></div>
    <button id="help" type="button" class="icon" title="Show keyboard and mouse help">?</button>
  `
  const lo = root.querySelector<HTMLInputElement>('#lo')
  const hi = root.querySelector<HTMLInputElement>('#hi')
  const file = root.querySelector<HTMLInputElement>('#file')
  const mode = root.querySelector<HTMLSelectElement>('#mode')
  const extractBtn = root.querySelector<HTMLButtonElement>('#extract')
  const exportBtn = root.querySelector<HTMLButtonElement>('#export')
  const scaleBtn = root.querySelector<HTMLButtonElement>('#scale')
  const scaleReset = root.querySelector<HTMLButtonElement>('#scale-reset')
  const scaleReadout = root.querySelector<HTMLSpanElement>('#scale-readout')
  const saveBtn = root.querySelector<HTMLButtonElement>('#save')
  const loadProj = root.querySelector<HTMLInputElement>('#loadproj')
  const nodeBtn = root.querySelector<HTMLButtonElement>('#nodeedit')
  const loupeBtn = root.querySelector<HTMLButtonElement>('#loupe-toggle')
  const facesBtn = root.querySelector<HTMLButtonElement>('#faces-toggle')
  const objMove = root.querySelector<HTMLButtonElement>('#objmove')
  const rulerBtn = root.querySelector<HTMLButtonElement>('#ruler-toggle')
  const undoBtn = root.querySelector<HTMLButtonElement>('#undo')
  const redoBtn = root.querySelector<HTMLButtonElement>('#redo')
  const helpBtn = root.querySelector<HTMLButtonElement>('#help')
  const newDraw = root.querySelector<HTMLButtonElement>('#newdraw')
  const drawBtn = root.querySelector<HTMLButtonElement>('#draw')
  const drawTools = root.querySelector<HTMLElement>('#draw-tools')
  const toolBtns: Record<DrawTool, HTMLButtonElement | null> = {
    polygon: root.querySelector<HTMLButtonElement>('#tool-polygon'),
    polyline: root.querySelector<HTMLButtonElement>('#tool-polyline'),
    freehand: root.querySelector<HTMLButtonElement>('#tool-freehand'),
    rect: root.querySelector<HTMLButtonElement>('#tool-rect'),
    circle: root.querySelector<HTMLButtonElement>('#tool-circle'),
  }
  const circleSides = root.querySelector<HTMLInputElement>('#circle-sides')
  const circleSidesWrap = root.querySelector<HTMLElement>('#circle-sides-wrap')
  const noop = {
    setScale: () => {},
    setNodeMode: () => {},
    setLoupe: () => {},
    setFaces: () => {},
    setDraw: () => {},
    setDrawTool: () => {},
    setMove: () => {},
    setRulers: () => {},
  }
  if (!lo || !hi || !file || !mode || !extractBtn || !exportBtn) return noop
  if (!scaleBtn || !scaleReset || !scaleReadout || !saveBtn || !loadProj || !nodeBtn) return noop
  if (!loupeBtn || !facesBtn || !helpBtn) return noop
  if (!newDraw || !drawBtn || !drawTools) return noop
  if (!toolBtns.polygon || !toolBtns.polyline || !toolBtns.freehand) return noop
  if (!toolBtns.rect || !toolBtns.circle || !circleSides || !circleSidesWrap) return noop
  if (!objMove || !rulerBtn || !undoBtn || !redoBtn) return noop

  // The Low/High intensity thresholds only apply to Material mode; hide them entirely in
  // Separator mode (colour-based) so the toolbar isn't cluttered with dead controls.
  const syncControls = (): void => {
    const isMaterial = mode.value === 'material'
    lo.disabled = !isMaterial
    hi.disabled = !isMaterial
    lo.closest('.tb-range')?.toggleAttribute('hidden', !isMaterial)
    hi.closest('.tb-range')?.toggleAttribute('hidden', !isMaterial)
  }
  syncControls()

  file.addEventListener('change', (e) => {
    const f = (e.target as HTMLInputElement).files?.[0]
    if (f) cb.onFile(f)
  })
  const emit = (): void => cb.onThreshold(Number(lo.value), Number(hi.value))
  lo.addEventListener('input', emit)
  hi.addEventListener('input', emit)
  mode.addEventListener('change', () => {
    syncControls()
    cb.onMode(mode.value as Mode)
  })
  extractBtn.addEventListener('click', () => cb.onExtract())
  exportBtn.addEventListener('click', () => cb.onExport())
  scaleBtn.addEventListener('click', () => cb.onScaleMode())
  scaleReset.addEventListener('click', () => cb.onScaleReset())
  nodeBtn.addEventListener('click', () => cb.onNodeMode())
  loupeBtn.addEventListener('click', () => cb.onLoupe())
  facesBtn.addEventListener('click', () => cb.onFaces())
  objMove.addEventListener('click', () => cb.onMove())
  rulerBtn.addEventListener('click', () => cb.onRulers())
  undoBtn.addEventListener('click', () => cb.onUndo())
  redoBtn.addEventListener('click', () => cb.onRedo())
  helpBtn.addEventListener('click', () => cb.onHelp())
  newDraw.addEventListener('click', () => cb.onNewDrawing())
  drawBtn.addEventListener('click', () => cb.onDraw())
  for (const tool of ['polygon', 'polyline', 'freehand', 'rect', 'circle'] as const) {
    toolBtns[tool]?.addEventListener('click', () => cb.onDrawTool(tool))
  }
  circleSides.addEventListener('input', () => {
    const n = Math.max(3, Math.min(240, Math.round(Number(circleSides.value) || 48)))
    cb.onCircleSegments(n)
  })
  saveBtn.addEventListener('click', () => cb.onSave())
  loadProj.addEventListener('change', (e) => {
    const f = (e.target as HTMLInputElement).files?.[0]
    if (f) cb.onLoadProject(f)
    loadProj.value = '' // allow re-loading the same file
  })

  return {
    setScale(scale, active) {
      scaleBtn.classList.toggle('active', active)
      scaleBtn.textContent = active ? 'Drag a segment…' : 'Set scale'
      const unit = scale === 1 ? '1 px = 1 unit' : `1 px = ${scale.toPrecision(4)} units`
      scaleReadout.textContent = unit
    },
    setNodeMode(active) {
      nodeBtn.classList.toggle('active', active)
      nodeBtn.textContent = active ? 'Editing nodes…' : 'Edit nodes'
    },
    setLoupe(active) {
      loupeBtn.classList.toggle('active', active)
    },
    setFaces(active) {
      facesBtn.classList.toggle('active', active)
    },
    setDraw(active) {
      drawBtn.classList.toggle('active', active)
      drawBtn.textContent = active ? 'Drawing…' : 'Draw'
      drawTools.toggleAttribute('hidden', !active)
      if (!active) circleSidesWrap.hidden = true
    },
    setDrawTool(tool) {
      for (const t of ['polygon', 'polyline', 'freehand', 'rect', 'circle'] as const) {
        toolBtns[t]?.classList.toggle('active', t === tool)
      }
      // The vertex-count field only applies to the circle tool.
      circleSidesWrap.hidden = drawTools.hidden || tool !== 'circle'
    },
    setMove(active) {
      objMove.classList.toggle('active', active)
      objMove.textContent = active ? 'Moving…' : 'Move'
    },
    setRulers(active) {
      rulerBtn.classList.toggle('active', active)
    },
  }
}
