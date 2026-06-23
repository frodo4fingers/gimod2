# Product

## Register

product

## Users

Geoscientists, geophysicists and modellers who need a Triangle/pyGIMLi `.poly` PLC
(Planar Linear Complex) from a filled-colour geological map image. Their context is a
desktop browser, mid-task in a meshing/inversion workflow: they have a scanned or
exported cross-section and need clean region geometry out of it in minutes, not hours.
They are technical, patient with dense controls, and intolerant of imprecision — a
marker in the wrong compartment or a boundary off by a few pixels is a real defect to
them.

## Product Purpose

GIMod 2.0 turns a coloured map image into editable vector geometry: it segments fills,
ignores black separator/fault/text marks, traces region boundaries on the pixel crack
lattice, and places one material marker per compartment, then lets the user refine the
result (move/split/connect/delete nodes, reclassify and re-marker regions, set a real-
world scale) and export a Triangle `.poly`. Success is a `.poly` that meshes correctly
on the first try with the right number of regions and markers — the tool's job is to get
out of the way of an expert doing precise work.

## Brand Personality

Precise, instrument-like, quietly confident. Three words: **exact, technical, calm-dense**.
It should feel like a well-made measuring instrument — every control legible and within
reach, nothing decorative competing with the map. The canvas is the subject; the chrome
serves it.

## Anti-references

- Generic SaaS dashboards (cards-everywhere, hero metrics, gradient accents, pill buttons).
- Warm cream/sand "editorial" marketing palettes; friendly consumer-app rounding and bounce.
- Oversized display typography and marketing-page motion. This is not a landing page.
- Anything that draws the eye away from the image being traced.

## Design Principles

- **The map is the subject.** Chrome is recessive; colour and emphasis are spent on the
  user's data (regions, markers, boundaries), not on the UI frame.
- **Legible precision.** Numerals, coordinates and markers are unambiguous at a glance;
  monospace where digits matter. No guessing which control does what.
- **Reach without clutter.** Dense is fine for experts, but every control earns its place
  and groups by task (detect · measure · edit · project).
- **Signal by more than colour.** Region/marker/boundary states are distinguishable by
  shape, ring, label or icon as well as hue, so the tool survives colour-blind use and
  busy map backgrounds.
- **Honest feedback.** Selected, hovered, hidden and edited states are visibly distinct;
  destructive actions read as destructive.

## Accessibility & Inclusion

Target WCAG 2.1 AA: body text ≥4.5:1, large/UI text ≥3:1, full keyboard operation
(region list arrow-nav, node-edit delete), visible focus. Colour-blind-safe: never signal
state by red/green alone — pair hue with ring weight, fill shape or iconography (the
overlay already rings selection/hover and uses magenta for holes). Honour
`prefers-reduced-motion` for every transition.
