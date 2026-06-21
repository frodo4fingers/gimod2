import type { Mode } from '../../core/engine/types'

export interface ToolbarCallbacks {
  onFile(file: File): void
  onThreshold(lo: number, hi: number): void
  onMode(mode: Mode): void
  onExtract(): void
  onExport(): void
  onScaleMode(): void // toggle the scale-reference gesture
  onScaleReset(): void // reset scale back to 1 px = 1 unit
  onSave(): void // download the project json
  onLoadProject(file: File): void // open a saved project
}

export interface ToolbarHandle {
  setScale(scale: number, active: boolean): void
}

export function mountToolbar(root: HTMLElement, cb: ToolbarCallbacks): ToolbarHandle {
  root.innerHTML = `
    <input id="file" type="file" accept="image/*" />
    <select id="mode">
      <option value="trennlinien">Trennlinien (geologisch)</option>
      <option value="material" disabled>Material (parkt)</option>
    </select>
    <label>Schwelle unten <input id="lo" type="range" min="0" max="255" value="0" /></label>
    <label>Schwelle oben <input id="hi" type="range" min="0" max="255" value="90" /></label>
    <button id="extract" type="button">Erkennen</button>
    <button id="scale" type="button">Maßstab setzen</button>
    <span id="scale-readout">1 px = 1 Einheit</span>
    <button id="scale-reset" type="button">↺</button>
    <button id="export" type="button">Export .poly</button>
    <button id="save" type="button">Projekt speichern</button>
    <label class="load-project">Projekt laden<input id="loadproj" type="file" accept=".json,application/json" hidden /></label>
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
  if (!lo || !hi || !file || !mode || !extractBtn || !exportBtn) return { setScale: () => {} }
  if (!scaleBtn || !scaleReset || !scaleReadout || !saveBtn || !loadProj) {
    return { setScale: () => {} }
  }

  const syncControls = (): void => {
    const isMaterial = mode.value === 'material'
    lo.disabled = !isMaterial
    hi.disabled = !isMaterial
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
  saveBtn.addEventListener('click', () => cb.onSave())
  loadProj.addEventListener('change', (e) => {
    const f = (e.target as HTMLInputElement).files?.[0]
    if (f) cb.onLoadProject(f)
    loadProj.value = '' // allow re-loading the same file
  })

  return {
    setScale(scale, active) {
      scaleBtn.classList.toggle('active', active)
      scaleBtn.textContent = active ? 'Strecke ziehen…' : 'Maßstab setzen'
      const unit = scale === 1 ? '1 px = 1 Einheit' : `1 px = ${scale.toPrecision(4)} Einheiten`
      scaleReadout.textContent = unit
    },
  }
}
