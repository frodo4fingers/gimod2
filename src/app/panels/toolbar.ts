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
    <button id="export" type="button">Export .poly</button>
  `
  const lo = root.querySelector<HTMLInputElement>('#lo')
  const hi = root.querySelector<HTMLInputElement>('#hi')
  const file = root.querySelector<HTMLInputElement>('#file')
  const exportBtn = root.querySelector<HTMLButtonElement>('#export')
  if (!lo || !hi || !file || !exportBtn) return

  file.addEventListener('change', (e) => {
    const f = (e.target as HTMLInputElement).files?.[0]
    if (f) cb.onFile(f)
  })
  const emit = (): void => cb.onThreshold(Number(lo.value), Number(hi.value))
  lo.addEventListener('input', emit)
  hi.addEventListener('input', emit)
  exportBtn.addEventListener('click', () => cb.onExport())
}
