# Design

Visual system for GIMod 2.0. Register: **product** (a precision tool). The guiding idea:
**the map is the subject** — the chrome is a recessive cool-neutral instrument frame, and
the only saturated colour in the UI belongs to the user's data (the geological image) and
the geometry overlay's signal set. See PRODUCT.md for strategy.

## Color

OKLCH throughout. Strategy: **restrained** — near-neutral architecture + one cool accent
used ≤10% of the surface.

### Why not the warm brand seed

The palette tool seeded a warm coral (≈36°). Rejected on purpose: geological map fills are
overwhelmingly warm earth tones (ochre, terracotta, sienna, olive) and the overlay already
spends saturated colour on cyan boundaries, yellow markers, magenta holes and green scale.
A warm chrome accent would camouflage against the data and weaken those signals. So the
system splits the spectrum by meaning: **cool = computed / tool chrome, warm = source
data, and the fixed overlay hues = geometry signals.** The accent is a cool instrument
blue, deliberately offset from the cyan overlay so chrome never reads as geometry.

### Neutral ramp (cool, hue 250, very low chroma)

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `oklch(0.965 0.004 250)` | `oklch(0.185 0.006 250)` | App frame background |
| `--surface` | `oklch(0.995 0.002 250)` | `oklch(0.235 0.008 250)` | Toolbar, sidebar, dialogs, inputs |
| `--surface-2` | `oklch(0.945 0.005 250)` | `oklch(0.285 0.009 250)` | Hover fills, raised chips |
| `--stage` | `oklch(0.91 0.006 250)` | `oklch(0.135 0.005 250)` | Recessed canvas well behind the image |
| `--border` | `oklch(0.89 0.006 250)` | `oklch(0.32 0.01 250)` | Hairlines, dividers, input borders |
| `--border-strong` | `oklch(0.80 0.008 250)` | `oklch(0.42 0.012 250)` | Focused/active control borders |
| `--ink` | `oklch(0.24 0.012 250)` | `oklch(0.93 0.01 250)` | Primary text |
| `--ink-muted` | `oklch(0.47 0.012 250)` | `oklch(0.66 0.012 250)` | Secondary text, coords, hints |

Contrast: ink-on-surface ≈ 11:1 (light) / 12:1 (dark); ink-muted-on-surface ≈ 4.7:1 both
modes — AA for body. Never drop body/label text below ink-muted.

### Accent — instrument blue (hue 248)

| Token | Light | Dark | Use |
|---|---|---|---|
| `--accent` | `oklch(0.55 0.16 248)` | `oklch(0.70 0.15 248)` | Active mode, focus ring, primary affordance |
| `--accent-hover` | `oklch(0.48 0.17 248)` | `oklch(0.76 0.15 248)` | Hover/pressed |
| `--accent-fg` | `oklch(0.99 0 0)` | `oklch(0.15 0.02 248)` | Text/icon on an accent fill |
| `--accent-subtle` | `oklch(0.95 0.03 248)` | `oklch(0.32 0.06 248)` | Tinted backgrounds (active button, selected row) |

### Semantic

| Token | Light | Dark | Use |
|---|---|---|---|
| `--danger` | `oklch(0.55 0.19 25)` | `oklch(0.70 0.17 25)` | Delete/destructive (always paired with ✕ + label, never colour-only) |

### Signal palette (data overlay — fixed, do NOT theme)

These live in `render/overlay.ts`, not CSS, and are the colour-blind-aware geometry
language. Documented here so chrome never reuses them: **boundary/node** cyan
`rgba(0,200,255)`, **marker** amber `rgba(255,200,0)`, **hole** magenta `rgba(255,0,200)`,
**scale** green `rgba(0,255,120)`, **selection/hover ring** white. State is carried by
ring weight + radius as well as hue (colour-blind-safe).

## Typography

Two families on a contrast axis — humanist sans for UI, monospace for anything numeric, so
digits, coordinates and marker numbers read exactly.

- `--font-ui`: `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`
- `--font-mono`: `ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, monospace`

Mono is applied to: marker inputs, coordinate readouts, the scale readout, threshold
values. Scale is small and dense (this is a tool, not a page): base 13px, header labels
13px/600, row meta 11–12px. No display sizes; no heading above 1.05rem. `font-variant-
numeric: tabular-nums` on mono numerics so columns don't jitter.

## Geometry & spacing

- Space scale (4px base): `--s1 .25rem · --s2 .5rem · --s3 .75rem · --s4 1rem · --s6 1.5rem`.
- Radius: `--r-sm 3px` (inputs/buttons), `--r-md 5px` (panels/dialogs). Instrument, not
  pill — nothing fully rounded.
- Borders: 1px hairlines in `--border`. Dividers separate toolbar groups.
- Elevation: flat. One soft shadow only on truly floating layers (loupe, dialog):
  `--shadow: 0 4px 20px -4px oklch(0.2 0.03 250 / 0.35)`.

## Components

- **Toolbar**: a `--surface` bar, controls clustered into task groups (project · mode ·
  detect · measure · edit · export) separated by 1px dividers; help pushed to the far
  right. Buttons and selects share one instrument style: `--surface`, 1px `--border`,
  `--r-sm`, hover → `--surface-2`. The active toggle (mode/loupe/scale/node) fills
  `--accent-subtle` with an `--accent` border and `--accent`-toned text.
- **Stage**: recessed `--stage` well; the image sits centered, `image-rendering: pixelated`
  preserved for honest pixel inspection.
- **Sidebar / region list**: a `--surface` panel. Rows are quiet until hover (`--surface-2`)
  or selection (`--accent-subtle` fill + left… no — full 1px `--accent` ring, never a side
  stripe). Swatch · mono marker input · mono coords · kind select · hide/delete icon
  buttons. Hidden rows at 0.5 opacity.
- **Loupe & help dialog**: floating `--surface` with `--shadow` and `--border`; dialog uses
  native `<dialog>` + `::backdrop` scrim.

## Motion

Functional only. 120–160ms `ease-out` (cubic-bezier(0.22,1,0.36,1)) on hover/active/focus
colour and border transitions; the selection/hover marker emphasis is drawn on the canvas,
not animated. No entrance reveals, no bounce. Every transition wrapped so
`@media (prefers-reduced-motion: reduce)` collapses it to none.

## Accessibility

WCAG AA (ratios above). Visible `:focus-visible` ring (2px `--accent`, 2px offset) on every
interactive control. Full keyboard paths already exist (region arrow-nav, node Delete).
Colour-blind-safe: chrome state never depends on hue alone (active = fill + border + weight;
delete = colour + ✕ + label), and the data signals pair hue with ring/shape.
