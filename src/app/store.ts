export type Listener = () => void

export interface Store<T> {
  get(): T
  set(patch: Partial<T>): void
  subscribe(fn: Listener): () => void
}

export function createStore<T extends object>(initial: T): Store<T> {
  let state = initial
  const listeners = new Set<Listener>()
  return {
    get: () => state,
    set(patch) {
      state = { ...state, ...patch }
      for (const l of listeners) l()
    },
    subscribe(fn) {
      listeners.add(fn)
      return () => {
        listeners.delete(fn)
      }
    },
  }
}
