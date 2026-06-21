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

  function update(rows: RegionRow[]): void {
    const regions = rows.filter((r) => r.kind === 'region').length
    header.textContent =
      rows.length === 0 ? 'Keine Regionen' : `Regionen: ${regions}/${rows.length}`

    list.replaceChildren(
      ...rows.map((r) => {
        const row = document.createElement('div')
        row.className = 'region-row'
        if (r.selected) row.classList.add('selected')
        if (r.hidden) row.classList.add('hidden')
        // Select on a click anywhere on the row except the interactive controls.
        row.addEventListener('click', (e) => {
          if ((e.target as HTMLElement).closest('input, select, button')) return
          cb.onSelect(r.selected ? null : r.id)
        })

        const swatch = document.createElement('span')
        swatch.className = 'swatch'
        swatch.style.background = r.color

        const marker = document.createElement('input')
        marker.type = 'number'
        marker.className = 'marker'
        marker.min = '0'
        marker.value = String(r.marker)
        marker.title = 'Marker (Triangle-Materialnummer)'
        marker.addEventListener('change', () => {
          const v = Number.parseInt(marker.value, 10)
          if (Number.isFinite(v)) cb.onMarker(r.id, v)
        })

        const coords = document.createElement('span')
        coords.className = 'coords'
        coords.textContent = `(${Math.round(r.x)}, ${Math.round(r.y)})`

        const kind = document.createElement('select')
        kind.className = 'kind'
        kind.title = 'Klassifizierung'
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
        hide.title = r.hidden ? 'Einblenden' : 'Ausblenden'
        hide.addEventListener('click', () => cb.onToggleHide(r.id))

        const del = document.createElement('button')
        del.type = 'button'
        del.className = 'del'
        del.textContent = '✕'
        del.title = 'Region löschen'
        del.addEventListener('click', () => cb.onDelete(r.id))

        row.append(swatch, marker, coords, kind, hide, del)
        return row
      }),
    )
  }

  return { update }
}
