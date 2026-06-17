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
      <option value="trennlinien">Trennlinien (geologisch)</option>
      <option value="material" disabled>Material (parkt)</option>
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
}
