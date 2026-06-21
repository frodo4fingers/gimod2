import type { Mode } from '../engine/types'
import type { PLCGraph } from '../plc/graph'

// Project serialisation: the editable state of a session as one JSON document, so a map
// in progress can be saved and reopened without re-running detection. The source image
// travels as a data URL produced by the app layer (encoding/decoding a bitmap needs a
// canvas), keeping this module pure and unit-testable. Ephemeral UI state (selection,
// hidden set, interaction mode) is intentionally not persisted.

export interface ProjectData {
  version: 1
  mode: Mode
  lo: number
  hi: number
  scale: number
  image: string | null // PNG data URL, or null if no image was loaded
  graph: PLCGraph
}

export function serializeProject(p: ProjectData): string {
  return JSON.stringify(p)
}

// Parse and validate a project document, throwing a descriptive Error on anything that
// does not match the expected shape so the app can surface a friendly message.
export function parseProject(text: string): ProjectData {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('Project is not valid JSON')
  }
  if (typeof raw !== 'object' || raw === null) throw new Error('Project is empty or invalid')
  const o = raw as Record<string, unknown>
  if (o.version !== 1) throw new Error(`Unknown project version: ${String(o.version)}`)
  if (o.mode !== 'separator' && o.mode !== 'material') {
    throw new Error(`Unknown mode: ${String(o.mode)}`)
  }
  if (typeof o.lo !== 'number' || typeof o.hi !== 'number' || typeof o.scale !== 'number') {
    throw new Error('Project: lo/hi/scale must be numbers')
  }
  if (o.image !== null && typeof o.image !== 'string') {
    throw new Error('Project: image must be a data URL string or null')
  }
  if (!isGraph(o.graph)) throw new Error('Project: graph is missing or invalid')
  return {
    version: 1,
    mode: o.mode,
    lo: o.lo,
    hi: o.hi,
    scale: o.scale,
    image: o.image,
    graph: o.graph,
  }
}

function isGraph(g: unknown): g is PLCGraph {
  if (typeof g !== 'object' || g === null) return false
  const o = g as Record<string, unknown>
  return (
    Array.isArray(o.nodes) &&
    Array.isArray(o.edges) &&
    Array.isArray(o.regions) &&
    Array.isArray(o.holes)
  )
}
