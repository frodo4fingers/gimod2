// A self-contained help overlay: a native <dialog> with a cheat sheet of every gesture
// and control. Mounted once; `toggle()` opens/closes it (wired to the toolbar "?" button).
// Lives in its own dialog appended to <body> so it floats above the canvas stack.

export interface HelpHandle {
  toggle(): void
}

const SECTIONS: ReadonlyArray<{ title: string; rows: ReadonlyArray<[string, string]> }> = [
  {
    title: 'Load an image',
    rows: [
      ['Choose file / paste / drop', 'Load a filled colour map (PNG, JPG…)'],
      ['Mode', 'Separator lines = geological fills split by black marks'],
      ['Detect', 'Trace region boundaries and place one marker per area'],
    ],
  },
  {
    title: 'Regions (sidebar list)',
    rows: [
      ['Click a row', 'Select the region (highlighted on the canvas)'],
      ['Hover a row', 'Light up that marker on the canvas'],
      ['↑ / ↓ arrows', 'Step the selection through the list'],
      ['Marker field', 'Triangle material number written to the .poly'],
      ['Classification', 'region / background (not exported) / hole'],
      ['Hide', 'Drop it from the overlay only (stays in the graph)'],
      ['Delete', 'Remove the marker; edges stay so Triangle merges the area'],
    ],
  },
  {
    title: 'Markers (on the canvas)',
    rows: [['Drag a marker', 'Move it to a better spot inside its region']],
  },
  {
    title: 'Draw tools (pick one from the tool strip)',
    rows: [
      ['New drawing', 'Start a blank canvas (or load an image to trace over)'],
      ['Polygon', 'Click vertices; close on first point, Enter or dbl-click'],
      ['Polyline', 'Open chain of segments; Enter or dbl-click to finish'],
      ['Freehand', 'Drag to sketch; kept exactly as drawn (no smoothing)'],
      ['Rectangle', 'Drag corner to corner'],
      ['Circle', 'Drag centre to radius; set the vertex count in "sides"'],
      ['Snapping', 'New vertices bind to nearby nodes/edges so regions share borders'],
      ['Backspace / Esc', 'Drop the last vertex / cancel the current shape'],
    ],
  },
  {
    title: 'Move, rulers & undo',
    rows: [
      ['Move', 'Click a shape to select it, drag to reposition the whole object'],
      ['Delete (in Move)', 'Remove the selected shape — its boundary and its marker'],
      ['Ruler', 'Toggle rulers (in scale units) along the top and left edges'],
      ['Undo / Redo', 'Ctrl/⌘ Z and Ctrl/⌘ Shift Z, or the ↶ / ↷ buttons'],
    ],
  },
  {
    title: 'Loupe',
    rows: [
      ['Loupe button', 'Toggle a magnifier that follows the cursor'],
      ['Wheel over the loupe', 'Zoom the magnification in / out'],
    ],
  },
  {
    title: 'Polygons (verify)',
    rows: [
      ['Polygons button', 'Toggle a live face view below the image'],
      ['Filled face', 'A closed region; its colour = the marker it holds'],
      ['Red marker ring', 'Region is open or merged — its boundary needs closing'],
    ],
  },
  {
    title: 'Set scale',
    rows: [
      ['Set scale → drag a segment', 'Draw over a feature of known length'],
      ['Enter real length', 'Stores px → unit; exported coordinates are scaled'],
      ['↺', 'Reset back to 1 px = 1 unit'],
    ],
  },
  {
    title: 'Edit nodes',
    rows: [
      ['Drag a node', 'Move a boundary vertex'],
      ['Click on an edge', 'Insert a new vertex there and drag it'],
      ['Shift-drag node → node', 'Draw an edge between them (e.g. close a gap)'],
      ['Delete / Backspace', 'Remove the selected node and its edges'],
    ],
  },
  {
    title: 'Project & export',
    rows: [
      ['Save project / Load project', 'Round-trip image + graph + scale as JSON'],
      ['Export .poly', 'Write the Triangle PLC geometry file'],
    ],
  },
]

function renderSection(s: { title: string; rows: ReadonlyArray<[string, string]> }): string {
  const rows = s.rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')
  return `<h3>${s.title}</h3><dl>${rows}</dl>`
}

export function mountHelp(): HelpHandle {
  const dialog = document.createElement('dialog')
  dialog.className = 'help-dialog'
  const body = SECTIONS.map(renderSection).join('')
  dialog.innerHTML = `
    <header><h2>How to use GIMod</h2><button id="help-close" type="button" title="Close help">Close</button></header>
    <div class="help-body">${body}</div>
  `
  document.body.appendChild(dialog)
  dialog.querySelector<HTMLButtonElement>('#help-close')?.addEventListener('click', () => {
    dialog.close()
  })
  return {
    toggle() {
      if (dialog.open) dialog.close()
      else dialog.showModal()
    },
  }
}
