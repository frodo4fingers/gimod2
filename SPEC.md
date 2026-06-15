# GIMod 2.0 — Spezifikation

> Neubau des alten [GIMod](https://github.com/frodo4fingers/gimod) als webbasiertes Werkzeug.
> Bild rein → erkannte Geometrie → `.poly` (PLC) raus.

## 1. Ziel & Abgrenzung

GIMod 2.0 erzeugt aus einem Bild ein 2D-Geometriemodell und exportiert es als
Triangle-`.poly`-Datei (PLC), wie sie pyGIMLis `readPLC` einliest.

**Bewusst NICHT enthalten:**

- keine Abhängigkeit zu pyGIMLi
- kein Meshing
- keine Zeichenwerkzeuge (World, Rectangle, Circle, Line, Polygon)
- keine Marker-Attributtabelle im alten Umfang (kommt später, schlank)

**Plattform:** webbasiert, GitHub-Pages-fähig. Vite + vanilla JS, kein Framework
nötig. KI-Engines werden lazy geladen, alles andere läuft sofort und offline.

## 2. Zentrales Datenformat: PLC-Graph

Alle Engines und beide Modi münden in dieselbe Struktur. Der `.poly`-Writer
mappt sie 1:1 — kein Polygon-Zerlegen nötig, weil `.poly` selbst genau das ist:
Knoten + Segmente + Regionen.

```
PLCGraph {
  nodes:   [ {id, x, y} ]                       // Bildkoordinaten
  edges:   [ {id, n1, n2, marker?} ]            // Segmente zwischen Knoten
  regions: [ {x, y, marker, attribute, kind} ]  // Innenpunkt + Klassifikation
  holes:   [ {x, y} ]                           // Löcher (keine Region)
}
```

- `kind` ∈ { region, background, hole } — steuert, was exportiert wird.
- Ein einzelnes Polygon ist nur der Sonderfall „ein Ring, keine geteilten Kanten".
- Ein planarer Graph (Trennlinien-Modus) teilt sich Kanten zwischen Flächen.

## 3. Zwei Modi für schwarze Linien

Dieselbe Bildeingabe, zwei Semantiken der Linien. Umschalter pro Extraktion.

### Modus „Material" (Beispiel: Blatt unterm Mikroskop)

Die Linie ist echtes Material (Zellwand) und darf eine eigene Region sein.

- Contour-Tracing → jede Region ein geschlossenes Polygon.
- Linien-/Wandnetz optional als eigene Region mit eigenem Marker.
- Naives Umfahren ist hier korrekt.

### Modus „Trennlinien" (Beispiel: geologischer Schnitt)

Die Linie trennt nur Schichten, hat keine eigene Materialität. Nachbarschichten
müssen sich im Modell **eine gemeinsame Kante teilen**.

Pipeline (pures JS, offline):

1. Binarisieren der Linien (geteilte Threshold-Stufe).
2. Skelettieren auf 1 px (Zhang-Suen).
3. Skelett → Graph: Verzweigungen und Enden werden Knoten, Pfade dazwischen
   werden zu ausgedünnten Polylinien.
4. Toleranz-Snapping loser Enden an nächste Kante/Knoten/Rand (fehleranfälligster
   Schritt — verhindert, dass der Flood-Fill aus einer Schicht ausläuft).
5. Flächen via Flood-Fill finden, je einen Innenpunkt-Marker setzen.
6. Randberührende Fläche = Hintergrund → kein Marker → fällt weg.

**Außengrenze beim geologischen Schnitt:** links, rechts, unten sind gerade
Kanten aus der Bounding-Box (können entfallen, wenn die Zeichnung den Rahmen
ausfüllt). Die unregelmäßige **Oberkante (Topografie)** wird aus dem Bild erkannt
— sie ist einfach eine der schwarzen Linien und braucht keine Sonderlogik. Ihre
Enden links/rechts docken per Snapping an die Seitenränder an.

## 4. Gemeinsame Bausteine (modus- und engine-unabhängig)

- **Bild laden:** Datei, Drag & Drop, Einfügen aus Zwischenablage; Downscaling.
- **Threshold-Binarisierung:** unterer/oberer Grenzwert — geteilte Stufe.
- **Vorschau:** Bild abgedunkelt, Polygone farbig, Knotenpunkte darüber.
- **Region-Liste:** pro Region Farbe, Knotenzahl, Fläche, Marker editierbar,
  ein-/ausblendbar, löschbar; **Umklassifizieren** Region / Hintergrund / Loch.
- **Marker:** automatischer Innenpunkt (echter Punkt *innerhalb* der Form, nicht
  naiver Schwerpunkt — alter X-Wing-Bug), per Drag verschiebbar.
- **Export:** Triangle-`.poly`, y-Achse geflippt, optionaler Maßstab Pixel→Meter
  über eine Referenzstrecke.

## 5. Engine-Interface

Jede Engine liefert unaufgefordert eine vollständige Geometrie (kein Klick-Prompt).

```
Engine {
  name
  load()                       // lazy; algorithmisch = no-op
  extract(image, params) -> PLCGraph
}
```

- **Algorithmisch** (MVP): Threshold + Tracing/Skelett. Deterministisch, Live-Regler.
- **Lokale KI** (später): SlimSAM/MobileSAM „segment everything" via ONNX Runtime
  Web / transformers.js (WASM/WebGPU). Masken → Tracer → Graph. Modell einmal
  geladen und gecacht, dann offline. Fortschrittsanzeige (CPU langsam).
- **Externe KI** (zuletzt): Adapter mit Nutzer-Key. Stärke = Semantik/Labels,
  nicht Pixelpräzision. Key-Handhabung offen (Browser-Key vs. Mini-Proxy).

## 6. Reihenfolge (Phasen)

**MVP (kein KI):**

1. Gerüst: Vite, Engine-Interface, PLC-Graph als zentrales Format.
2. Bild laden.
3. Threshold-Binarisierung (geteilte Stufe).
4. Modus-Umschalter: Material / Trennlinien.
5. Material-Zweig: Contour-Tracing → Graph.
6. Trennlinien-Zweig: Skelett → Graph (die Pipeline aus §3).
7. Vorschau, Region-Liste, Umklassifizieren, Marker-Drag (auf dem Graph).
8. `.poly`-Export (y-Flip, Maßstab).

**Danach:**

9. Lokale KI (SlimSAM „segment everything").
10. Externe KI (Adapter).
11. Kür: Knoten manuell editieren, Projekt speichern/laden.

## 7. Offene Punkte

- **Lose Enden ohne Andockpunkt** (z. B. auslaufende Verwerfung): wegwerfen /
  bis zum nächsten Treffer verlängern / als hängende Kante behalten?
  → klären beim Bau des Trennlinien-Zweigs.
- **Externe KI:** Anbieter und Key-Handhabung.
- **Verschachtelte Konturen** im Material-Modus: vorerst als separate Regionen,
  echte Löcher später.

## 8. Lehren aus GIMod 1.x

- Figur wurde nach jedem Polygon komplett neu gezeichnet → hier inkrementell.
- PyQt4/5-Dualsupport fragil → entfällt (Web).
- Marker landeten außerhalb der Form → echter Innenpunkt + manuelle Korrektur.
- `openAnyFile` konnte nur PLC, Bild-Hintergrund „upside down" → y-Flip zentral.
