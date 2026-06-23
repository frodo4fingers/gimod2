import type { RegionKind } from '../../core/plc/graph'

// Region list: one row per region in the graph (regardless of kind, so a region
// reclassified to hole/background can be changed back). Each row shows a colour swatch
// sampled at the marker, the editable Triangle marker number, the marker coordinates and
// a kind selector, plus hide and delete actions. The panel is presentational: it renders
// the rows it is handed and reports edits through callbacks; all state lives in the store.

export interface RegionRow {
  id: number
  marker: number
  kind: RegionKind
  x: number
  y: number
  color: string // css colour sampled at the marker
  hidden: boolean
  selected: boolean
}

export interface RegionListCallbacks {
  onSelect(id: number | null): void
  onHover(id: number | null): void // row hover -> light up the marker on the canvas
  onMarker(id: number, marker: number): void
  onKind(id: number, kind: RegionKind): void
  onToggleHide(id: number): void
  onDelete(id: number): void
}

const KINDS: RegionKind[] = ['region', 'background', 'hole']

export function mountRegionList(
  root: HTMLElement,
  cb: RegionListCallbacks,
): { update(rows: RegionRow[]): void } {
  const header = document.createElement('div')
  header.className = 'region-list-header'
  const list = document.createElement('div')
  list.className = 'region-list'
  root.replaceChildren(header, list)
  let lastSelected: number | null = null
  let lastSig = ''

  function update(rows: RegionRow[]): void {
    // Rebuild the DOM only when the row data actually changes. Hovering a row drives a
    // store update (to light up the canvas marker) which re-renders, but the rows are
    // identical; without this guard every hover would replaceChildren mid-interaction and
    // destroy the node a click is landing on, making the list unclickable. Hover styling
    // itself is pure CSS (:hover), so the DOM needs no rebuild for it.
    const sig = JSON.stringify(rows)
    if (sig === lastSig) return
    lastSig = sig

    const regions = rows.filter((r) => r.kind === 'region').length
    header.textContent = rows.length === 0 ? 'No regions' : `Regions: ${regions}/${rows.length}`

    list.replaceChildren(
      ...rows.map((r) => {
        const row = document.createElement('div')
        row.className = 'region-row'
        row.dataset.id = String(r.id)
        if (r.selected) row.classList.add('selected')
        if (r.hidden) row.classList.add('hidden')
        // Select on a click anywhere on the row except the interactive controls.
        row.addEventListener('click', (e) => {
          if ((e.target as HTMLElement).closest('input, select, button')) return
          cb.onSelect(r.selected ? null : r.id)
        })
        row.addEventListener('mouseenter', () => cb.onHover(r.id))
        row.addEventListener('mouseleave', () => cb.onHover(null))

        const swatch = document.createElement('span')
        swatch.className = 'swatch'
        swatch.style.background = r.color

        const marker = document.createElement('input')
        marker.type = 'number'
        marker.className = 'marker'
        marker.min = '0'
        marker.value = String(r.marker)
        marker.title = 'Marker (Triangle material number)'
        marker.addEventListener('change', () => {
          const v = Number.parseInt(marker.value, 10)
          if (Number.isFinite(v)) cb.onMarker(r.id, v)
        })

        const coords = document.createElement('span')
        coords.className = 'coords'
        coords.textContent = `(${Math.round(r.x)}, ${Math.round(r.y)})`

        const kind = document.createElement('select')
        kind.className = 'kind'
        kind.title = 'Classification'
        for (const k of KINDS) {
          const opt = document.createElement('option')
          opt.value = k
          opt.textContent = k
          if (k === r.kind) opt.selected = true
          kind.append(opt)
        }
        kind.addEventListener('change', () => cb.onKind(r.id, kind.value as RegionKind))

        const hide = document.createElement('button')
        hide.type = 'button'
        hide.className = 'hide'
        hide.textContent = r.hidden ? '🙈' : '👁'
        hide.title = r.hidden ? 'Show' : 'Hide'
        hide.addEventListener('click', () => cb.onToggleHide(r.id))

        const del = document.createElement('button')
        del.type = 'button'
        del.className = 'del'
        del.textContent = '✕'
        del.title = 'Delete region'
        del.addEventListener('click', () => cb.onDelete(r.id))

        row.append(swatch, marker, coords, kind, hide, del)
        return row
      }),
    )

    // When the selection changes (e.g. arrow-key navigation) bring its row into view.
    const sel = rows.find((r) => r.selected)?.id ?? null
    if (sel !== null && sel !== lastSelected) {
      list.querySelector<HTMLElement>(`.region-row[data-id="${sel}"]`)?.scrollIntoView({
        block: 'nearest',
      })
    }
    lastSelected = sel
  }

  return { update }
}
