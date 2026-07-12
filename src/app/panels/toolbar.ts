import type { Mode } from '../../core/engine/types'
import type { DrawTool } from '../interact/draw'

// The canvas "tools" (single-select): interaction modes plus the drawing tools, shown as
// one always-visible icon strip so every tool is visible at a glance. 'scale' stays a
// separate labelled control because it carries a readout and is a one-shot gesture.
export type Tool = 'select' | 'node' | 'move' | DrawTool

const TOOLS: readonly Tool[] = [
  'select',
  'node',
  'move',
  'polygon',
  'polyline',
  'freehand',
  'rect',
  'circle',
]

export interface ToolbarCallbacks {
  onFile(file: File): void
  onNewDrawing(): void
  onThreshold(lo: number, hi: number): void
  onMode(mode: Mode): void
  onExtract(): void
  onScaleMode(): void
  onScaleReset(): void
  onUnit(unit: string): void
  onTool(tool: Tool): void
  onCircleSegments(n: number): void
  onLoupe(): void
  onFaces(): void
  onRulers(): void
  onUndo(): void
  onRedo(): void
  onExport(): void
  onSave(): void
  onLoadProject(file: File): void
  onHelp(): void
}

export interface ToolbarHandle {
  setScale(scale: number, active: boolean): void
  setActiveTool(tool: Tool | null): void
  setLoupe(active: boolean): void
  setFaces(active: boolean): void
  setRulers(active: boolean): void
}

export function mountToolbar(root: HTMLElement, cb: ToolbarCallbacks): ToolbarHandle {
  // Icons are inline monochrome line SVGs (currentColor) so they inherit hover/active
  // colour and stay crisp; kept in the template literal so they aren't line-wrapped.
  root.innerHTML = `
    <div class="tb-group">
      <label class="tb-file" title="Open a map image (or paste / drop one)" aria-label="Open image">
        <input id="file" type="file" accept="image/*" hidden />
        <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="12" height="10" rx="1.5"/><circle cx="5.6" cy="6.6" r="1.1"/><path d="M2.5 12 L6 8.5 L8.5 11 L10.5 9 L13.5 12" stroke-linecap="round"/></svg>
      </label>
      <button id="newdraw" type="button" class="icon" title="New blank drawing canvas" aria-label="New drawing"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="2" width="10" height="12" rx="1.5"/><path d="M8 5.5 V10.5 M5.5 8 H10.5"/></svg></button>
    </div>
    <div class="tb-group">
      <select id="mode" title="Detection mode">
        <option value="separator">Separator lines (geological)</option>
        <option value="material" disabled>Material (parked)</option>
      </select>
      <button id="extract" type="button" class="primary" title="Detect regions and place one marker per area">Detect</button>
      <label class="tb-range" title="Material mode: darkest pixel kept as foreground">Low <input id="lo" type="range" min="0" max="255" value="0" /></label>
      <label class="tb-range" title="Material mode: brightest pixel kept as foreground">High <input id="hi" type="range" min="0" max="255" value="90" /></label>
    </div>
    <div class="tb-group">
      <span class="tb-tools" role="group" aria-label="Tool">
        <button id="tool-select" type="button" class="icon" title="Select — click a marker to select, drag to move it" aria-label="Select"><svg viewBox="0 0 16 16" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M3.5 2.5 L3.5 12.5 L6.2 9.9 L8 13.6 L9.6 12.85 L7.8 9.2 L11.5 9.2 Z"/></svg></button>
        <button id="tool-node" type="button" class="icon" title="Edit nodes — drag a vertex, click an edge to split, shift-drag to connect, Delete to remove" aria-label="Edit nodes"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 11.5 L8 5 L13.5 9"/><rect x="1.3" y="10.3" width="2.4" height="2.4"/><rect x="6.8" y="3.8" width="2.4" height="2.4"/><rect x="12.3" y="7.8" width="2.4" height="2.4"/></svg></button>
        <button id="tool-move" type="button" class="icon" title="Move — drag any part of a shape to reposition the whole object" aria-label="Move object"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2 V14 M2 8 H14 M8 2 L6.4 4 M8 2 L9.6 4 M8 14 L6.4 12 M8 14 L9.6 12 M2 8 L4 6.4 M2 8 L4 9.6 M14 8 L12 6.4 M14 8 L12 9.6"/></svg></button>
        <span class="tb-div" aria-hidden="true"></span>
        <button id="tool-polygon" type="button" class="icon" title="Polygon — click each vertex, close on the first point / Enter / double-click" aria-label="Polygon"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><polygon points="8 2 13.7 6.3 11.5 13 4.5 13 2.3 6.3"/></svg></button>
        <button id="tool-polyline" type="button" class="icon" title="Polyline — click vertices for an open chain; Enter or double-click to finish" aria-label="Polyline"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="2 12 6 5 10 11 14 4"/></svg></button>
        <button id="tool-freehand" type="button" class="icon" title="Freehand — drag to sketch a shape (kept exactly as drawn)" aria-label="Freehand"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12c2-5 4-5 6-2s4-2 6-5"/></svg></button>
        <button id="tool-rect" type="button" class="icon" title="Rectangle — drag corner to corner" aria-label="Rectangle"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="3.5" width="11" height="9" rx="1"/></svg></button>
        <button id="tool-circle" type="button" class="icon" title="Circle — drag centre to radius" aria-label="Circle"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/></svg></button>
      </span>
      <label class="tb-sides" id="circle-sides-wrap" title="Number of vertices in a drawn circle" hidden>sides <input id="circle-sides" type="number" min="3" max="240" value="48" /></label>
    </div>
    <div class="tb-group">
      <button id="scale" type="button" title="Set scale — drag a segment of known length">Set scale</button>
      <select id="unit" title="Measurement unit for the scale and rulers">
        <option value="px">px</option>
        <option value="cm">cm</option>
        <option value="m">m</option>
      </select>
      <span id="scale-readout">1 px = 1 px</span>
      <button id="scale-reset" type="button" class="icon" title="Reset scale to 1 px = 1 unit" aria-label="Reset scale">↺</button>
    </div>
    <div class="tb-group">
      <button id="undo" type="button" class="icon" title="Undo (Ctrl/⌘ Z)" aria-label="Undo">↶</button>
      <button id="redo" type="button" class="icon" title="Redo (Ctrl/⌘ Shift Z)" aria-label="Redo">↷</button>
    </div>
    <div class="tb-group">
      <button id="loupe-toggle" type="button" class="icon" title="Loupe — magnifier that follows the cursor" aria-label="Loupe"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><circle cx="6.5" cy="6.5" r="4"/><path d="M9.4 9.4 L14 14"/></svg></button>
      <button id="faces-toggle" type="button" class="icon" title="Polygons — live face view below the image" aria-label="Polygon view"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><path fill="currentColor" fill-opacity="0.3" d="M8 2 L14 6 L11.5 13 L4.5 13 L2 6 Z"/></svg></button>
      <button id="ruler-toggle" type="button" class="icon" title="Rulers along the top and left edges" aria-label="Rulers"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="12" height="6" rx="1"/><path d="M5 5 V8 M8 5 V8.5 M11 5 V8"/></svg></button>
    </div>
    <div class="tb-group">
      <button id="export" type="button" title="Export the Triangle .poly geometry file">Export</button>
      <button id="save" type="button" title="Save the project (image + geometry + scale) as JSON">Save</button>
      <label class="load-project" title="Open a saved .gimod.json project" aria-label="Load project">Load<input id="loadproj" type="file" accept=".json,application/json" hidden /></label>
    </div>
    <div class="tb-spacer"></div>
    <button id="help" type="button" class="icon" title="Show keyboard and mouse help" aria-label="Help">?</button>
  `
  const q = <T extends HTMLElement>(sel: string): T | null => root.querySelector<T>(sel)
  const file = q<HTMLInputElement>('#file')
  const newDraw = q<HTMLButtonElement>('#newdraw')
  const mode = q<HTMLSelectElement>('#mode')
  const lo = q<HTMLInputElement>('#lo')
  const hi = q<HTMLInputElement>('#hi')
  const extractBtn = q<HTMLButtonElement>('#extract')
  const scaleBtn = q<HTMLButtonElement>('#scale')
  const scaleReadout = q<HTMLSpanElement>('#scale-readout')
  const scaleReset = q<HTMLButtonElement>('#scale-reset')
  const unitSel = q<HTMLSelectElement>('#unit')
  const undoBtn = q<HTMLButtonElement>('#undo')
  const redoBtn = q<HTMLButtonElement>('#redo')
  const loupeBtn = q<HTMLButtonElement>('#loupe-toggle')
  const facesBtn = q<HTMLButtonElement>('#faces-toggle')
  const rulerBtn = q<HTMLButtonElement>('#ruler-toggle')
  const exportBtn = q<HTMLButtonElement>('#export')
  const saveBtn = q<HTMLButtonElement>('#save')
  const loadProj = q<HTMLInputElement>('#loadproj')
  const helpBtn = q<HTMLButtonElement>('#help')
  const circleSides = q<HTMLInputElement>('#circle-sides')
  const circleSidesWrap = q<HTMLElement>('#circle-sides-wrap')
  const toolBtns = {} as Record<Tool, HTMLButtonElement | null>
  for (const t of TOOLS) toolBtns[t] = q<HTMLButtonElement>(`#tool-${t}`)

  const noop: ToolbarHandle = {
    setScale: () => {},
    setActiveTool: () => {},
    setLoupe: () => {},
    setFaces: () => {},
    setRulers: () => {},
  }
  if (!file || !newDraw || !mode || !lo || !hi || !extractBtn) return noop
  if (!scaleBtn || !scaleReadout || !scaleReset || !unitSel || !undoBtn || !redoBtn) return noop
  if (!loupeBtn || !facesBtn || !rulerBtn) return noop
  if (!exportBtn || !saveBtn || !loadProj || !helpBtn) return noop
  if (!circleSides || !circleSidesWrap) return noop
  if (TOOLS.some((t) => !toolBtns[t])) return noop

  // Low/High thresholds only apply to Material mode; hide them entirely in Separator mode.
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
    file.value = '' // allow re-opening the same file
  })
  newDraw.addEventListener('click', () => cb.onNewDrawing())
  const emit = (): void => cb.onThreshold(Number(lo.value), Number(hi.value))
  lo.addEventListener('input', emit)
  hi.addEventListener('input', emit)
  mode.addEventListener('change', () => {
    syncControls()
    cb.onMode(mode.value as Mode)
  })
  extractBtn.addEventListener('click', () => cb.onExtract())
  scaleBtn.addEventListener('click', () => cb.onScaleMode())
  scaleReset.addEventListener('click', () => cb.onScaleReset())
  unitSel.addEventListener('change', () => cb.onUnit(unitSel.value))
  for (const t of TOOLS) toolBtns[t]?.addEventListener('click', () => cb.onTool(t))
  circleSides.addEventListener('input', () => {
    cb.onCircleSegments(Math.max(3, Math.min(240, Math.round(Number(circleSides.value) || 48))))
  })
  undoBtn.addEventListener('click', () => cb.onUndo())
  redoBtn.addEventListener('click', () => cb.onRedo())
  loupeBtn.addEventListener('click', () => cb.onLoupe())
  facesBtn.addEventListener('click', () => cb.onFaces())
  rulerBtn.addEventListener('click', () => cb.onRulers())
  exportBtn.addEventListener('click', () => cb.onExport())
  saveBtn.addEventListener('click', () => cb.onSave())
  loadProj.addEventListener('change', (e) => {
    const f = (e.target as HTMLInputElement).files?.[0]
    if (f) cb.onLoadProject(f)
    loadProj.value = ''
  })
  helpBtn.addEventListener('click', () => cb.onHelp())

  return {
    setScale(scale, active) {
      scaleBtn.classList.toggle('active', active)
      scaleBtn.textContent = active ? 'Drag a segment…' : 'Set scale'
      const u = unitSel.value
      scaleReadout.textContent =
        scale === 1 ? `1 px = 1 ${u}` : `1 px = ${scale.toPrecision(4)} ${u}`
    },
    setActiveTool(tool) {
      for (const t of TOOLS) toolBtns[t]?.classList.toggle('active', t === tool)
      circleSidesWrap.hidden = tool !== 'circle'
    },
    setLoupe(active) {
      loupeBtn.classList.toggle('active', active)
    },
    setFaces(active) {
      facesBtn.classList.toggle('active', active)
    },
    setRulers(active) {
      rulerBtn.classList.toggle('active', active)
    },
  }
}
