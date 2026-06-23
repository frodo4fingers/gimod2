# GIMod 2.0

[![CI](https://github.com/frodo4fingers/gimod2/actions/workflows/ci.yml/badge.svg)](https://github.com/frodo4fingers/gimod2/actions/workflows/ci.yml)

**Turn a coloured geological map image into a Triangle `.poly` (PLC) geometry file — in the browser.**

GIMod 2.0 is a web rebuild of the original [GIMod](https://github.com/frodo4fingers/gimod).
Drop in a filled-colour cross-section, let it trace the region boundaries, refine the result
by hand, set a real-world scale, and export a [Triangle](https://www.cs.cmu.edu/~quake/triangle.html)
`.poly` Planar Linear Complex ready for meshing (e.g. with [pyGIMLi](https://www.pygimli.org/)).

Everything runs client-side — no upload, no server, no install. **[Live app →](https://frodo4fingers.github.io/gimod2/)**

---

## What it does

You give it a coloured map where layers are filled regions and faults / separators / text /
hatching are drawn in **black**. It:

1. **Segments** the image into colour regions, ignoring the black marks.
2. **Recovers boundaries** from the colour changes — a black line between two fills becomes a
   single centre-line boundary; a black mark *inside* one layer simply dissolves into it.
3. **Traces** clean region boundaries on the pixel crack-lattice (so even a layer that pinches
   to one pixel never shatters) and drops one **material marker** into each compartment.
4. Lets you **edit** the geometry and **export** a Triangle `.poly`.

## Features

- **Automatic region detection** tuned for filled geological maps (dark-mark absorption,
  crack-lattice boundary tracing).
- **Region list** — per region: recolour-coded swatch, editable Triangle marker number,
  reclassify (region / background / hole), hide, delete. Arrow-key navigation; hover a row to
  light up its marker on the canvas.
- **Manual node editing** — drag a boundary vertex, click an edge to insert one, shift-drag to
  draw a new edge (close a gap), Delete to remove a node.
- **Live polygon view** — toggle a reconstructed face view below the image; each closed region
  fills in its colour, and any region whose boundary is still open or merged is flagged red.
- **Scale reference** — drag over a feature of known length to set px → metres; exported
  coordinates are scaled.
- **Magnifier loupe** for pixel-level inspection of the boundary vs. the source image.
- **Save / load projects** as JSON (image + geometry + scale), round-tripped losslessly.
- **Light & dark themes**, full keyboard support, paste / drag-and-drop image loading.

## Usage

1. **Load** an image — file picker, paste (Ctrl/Cmd-V), or drag-and-drop.
2. **Detect** — trace regions and place markers.
3. **Refine** — fix markers and boundaries with the region list and node editor; toggle
   **Polygons** to verify every region is closed (no red rings).
4. **Set scale** (optional) — drag a segment of known length and enter its real length.
5. **Export .poly** — or **Save project** to continue later.

### Controls

| Where | Action | Result |
|---|---|---|
| Canvas | Drag a marker | Move it within its region |
| Canvas | Drag a node *(Edit nodes)* | Move a boundary vertex |
| Canvas | Click an edge *(Edit nodes)* | Insert a vertex and drag it |
| Canvas | Shift-drag node → node *(Edit nodes)* | Draw an edge between them |
| Canvas | Delete / Backspace *(Edit nodes)* | Remove the selected node |
| Sidebar | Click a row | Select the region |
| Sidebar | ↑ / ↓ | Step through regions |
| Sidebar | Hover a row | Light up the marker on the canvas |
| Toolbar | Set scale | Drag a known-length segment, enter its length |

The in-app **?** button shows the full cheat-sheet.

## How it works

```
image → quantise colours (ignore black marks)
      → grow fills over the black pixels (boundaries land on the mark centre-lines)
      → denoise speckle + dissolve enclosed text/halo islands
      → trace region boundaries on the crack-lattice  → PLC (nodes + edges)
      → one deepest-interior marker per colour component
      → [ manual edits ] → write Triangle .poly
```

The exported `.poly` contains the boundary nodes, the boundary segments, and one region marker
per compartment (carrying the Triangle material number). See
[`DESIGN.md`](DESIGN.md) for the visual system and [`PRODUCT.md`](PRODUCT.md) for the product
brief.

## Development

Requires Node 18+.

```bash
npm install
npm run dev        # http://localhost:5173/gimod2/
```

| Script | Purpose |
|---|---|
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Type-check and build for production |
| `npm run preview` | Preview the production build |
| `npm test` | Run the Vitest suite |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | Biome check |
| `npm run format` | Biome format (write) |

**Stack:** Vite + TypeScript (strict, no UI framework), Biome, Vitest — zero runtime
dependencies. The core image/geometry pipeline lives in `src/core/` (pure, fully unit-tested);
the browser UI lives in `src/app/`. Deployed to GitHub Pages via `.github/workflows/deploy.yml`.

## License

[MIT](LICENSE) © frodo4fingers
