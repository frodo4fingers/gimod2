import { describe, expect, it } from 'vitest'
import { addEdge, addNode, addRegion, emptyGraph } from '../../../src/core/plc/graph'
import { type ProjectData, parseProject, serializeProject } from '../../../src/core/project/io'

function sampleProject(): ProjectData {
  const graph = emptyGraph()
  addNode(graph, 0, 0)
  addNode(graph, 4, 0)
  addEdge(graph, 0, 1)
  addRegion(graph, { x: 2, y: 1, marker: 1, attribute: 0, kind: 'region' })
  return { version: 1, mode: 'trennlinien', lo: 0, hi: 90, scale: 0.5, image: null, graph }
}

describe('project io', () => {
  it('round-trips a project loss-lessly', () => {
    const p = sampleProject()
    const back = parseProject(serializeProject(p))
    expect(back).toEqual(p)
    expect(back.graph.nodes).toHaveLength(2)
    expect(back.graph.edges).toHaveLength(1)
    expect(back.graph.regions[0]).toEqual({
      id: 0,
      x: 2,
      y: 1,
      marker: 1,
      attribute: 0,
      kind: 'region',
    })
    expect(back.scale).toBe(0.5)
  })

  it('preserves an image data URL', () => {
    const p = { ...sampleProject(), image: 'data:image/png;base64,AAAA' }
    expect(parseProject(serializeProject(p)).image).toBe('data:image/png;base64,AAAA')
  })

  it('rejects malformed JSON', () => {
    expect(() => parseProject('{not json')).toThrow(/JSON/)
  })

  it('rejects an unknown version', () => {
    expect(() => parseProject(JSON.stringify({ version: 2 }))).toThrow(/version/i)
  })

  it('rejects a missing graph', () => {
    const bad = { version: 1, mode: 'trennlinien', lo: 0, hi: 0, scale: 1, image: null }
    expect(() => parseProject(JSON.stringify(bad))).toThrow(/graph/)
  })
})
