import type { BinaryImage } from '../image/threshold'
import type { PLCGraph } from '../plc/graph'

export type Mode = 'material' | 'trennlinien'

export interface ExtractParams {
  mode: Mode
  tolerance: number
}

export interface Engine {
  name: string
  load(): Promise<void>
  extract(image: BinaryImage, params: ExtractParams): PLCGraph
}
