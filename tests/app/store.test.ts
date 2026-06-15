import { describe, expect, it, vi } from 'vitest'
import { createStore } from '../../src/app/store'

describe('createStore', () => {
  it('notifies subscribers on set and merges patches', () => {
    const store = createStore({ count: 0, label: 'a' })
    const fn = vi.fn()
    store.subscribe(fn)
    store.set({ count: 1 })
    expect(store.get()).toEqual({ count: 1, label: 'a' })
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('unsubscribe stops notifications', () => {
    const store = createStore({ count: 0 })
    const fn = vi.fn()
    const off = store.subscribe(fn)
    off()
    store.set({ count: 5 })
    expect(fn).not.toHaveBeenCalled()
  })
})
