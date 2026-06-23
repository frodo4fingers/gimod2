import type { Mode } from '../../core/engine/types'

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
}

export interface ToolbarHandle {
  setScale(scale: number, active: boolean): void
  setNodeMode(active: boolean): void
  setLoupe(active: boolean): void
  setFaces(active: boolean): void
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
      <button id="loupe-toggle" type="button" title="Toggle a magnifier loupe that follows the cursor">Loupe</button>
      <button id="faces-toggle" type="button" title="Toggle the live polygon view below the image">Polygons</button>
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
  const helpBtn = root.querySelector<HTMLButtonElement>('#help')
  const noop = {
    setScale: () => {},
    setNodeMode: () => {},
    setLoupe: () => {},
    setFaces: () => {},
  }
  if (!lo || !hi || !file || !mode || !extractBtn || !exportBtn) return noop
  if (!scaleBtn || !scaleReset || !scaleReadout || !saveBtn || !loadProj || !nodeBtn) return noop
  if (!loupeBtn || !facesBtn || !helpBtn) return noop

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
  helpBtn.addEventListener('click', () => cb.onHelp())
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
  }
}
