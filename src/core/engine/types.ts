import type { BinaryImage } from '../image/threshold'
import type { PLCGraph } from '../plc/graph'

export type Mode = 'material' | 'separator'

export interface ExtractParams {
  mode: Mode
  tolerance: number
  // Colour label map for separator-line mode: when present, region boundaries are traced
  // directly off the crack lattice instead of the seam-mask/skeleton fallback.
  labels?: { labels: Int32Array; width: number; height: number }
}

export interface Engine {
  name: string
  load(): Promise<void>
  extract(image: BinaryImage, params: ExtractParams): PLCGraph
}
