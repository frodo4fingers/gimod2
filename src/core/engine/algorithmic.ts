import type { BinaryImage } from '../image/threshold'
import { type PLCGraph, emptyGraph } from '../plc/graph'
import type { Engine, ExtractParams } from './types'

export class AlgorithmicEngine implements Engine {
  name = 'Algorithmisch'

  async load(): Promise<void> {}

  extract(_image: BinaryImage, _params: ExtractParams): PLCGraph {
    // Material branch → Milestone 2, Trennlinien branch → Milestone 3.
    return emptyGraph()
  }
}
