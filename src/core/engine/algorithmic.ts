import type { BinaryImage } from '../image/threshold'
import type { PLCGraph } from '../plc/graph'
import type { Point } from '../plc/interior-point'
import { extractSeparatorLines } from '../skeleton/separator-lines'
import { labelComponents } from '../trace/components'
import { simplifyCollinear, traceContour } from '../trace/contour'
import { traceLabelBoundaries } from '../trace/label-boundaries'
import { ringsToPlc } from '../trace/rings-to-plc'
import type { Engine, ExtractParams } from './types'

export class AlgorithmicEngine implements Engine {
  name = 'Algorithmic'

  async load(): Promise<void> {}

  extract(image: BinaryImage, params: ExtractParams): PLCGraph {
    if (params.mode === 'material') return extractMaterial(image)
    if (params.labels) return traceLabelBoundaries(params.labels, params.tolerance)
    return extractSeparatorLines(image, params.tolerance)
  }
}

function extractMaterial(image: BinaryImage): PLCGraph {
  const map = labelComponents(image)
  const rings: Point[][] = []
  for (let label = 1; label <= map.count; label++) {
    const ring = simplifyCollinear(traceContour(map, label))
    if (ring.length >= 3) rings.push(ring)
  }
  return ringsToPlc(rings)
}
