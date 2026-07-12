import { describe, expect, it } from 'vitest'
import { createHistory } from '../../src/app/history'

describe('createHistory', () => {
  it('undo returns the last pushed state; redo replays it', () => {
    const h = createHistory<number>()
    h.push(1) // snapshot of "1" before moving to "2"
    h.push(2) // snapshot of "2" before moving to "3" (current = 3)
    expect(h.undo(3)).toBe(2) // back to 2
    expect(h.undo(2)).toBe(1) // back to 1
    expect(h.undo(1)).toBeNull() // nothing older
    expect(h.redo()).toBe(2) // forward to 2
    expect(h.redo()).toBe(3) // forward to 3
    expect(h.redo()).toBeNull()
  })

  it('a fresh push clears the redo future', () => {
    const h = createHistory<number>()
    h.push(1)
    expect(h.undo(2)).toBe(1)
    h.push(5) // new branch — future (2) is discarded
    expect(h.redo()).toBeNull()
  })

  it('caps the history depth', () => {
    const h = createHistory<number>(2)
    h.push(1)
    h.push(2)
    h.push(3) // drops "1"
    expect(h.undo(4)).toBe(3)
    expect(h.undo(3)).toBe(2)
    expect(h.undo(2)).toBeNull()
  })
})
