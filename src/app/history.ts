// A minimal undo/redo snapshot stack. `push(prev)` records the state *before* a change;
// `undo(current)` steps back (parking current on the redo future); `redo()` steps forward.
// The store holds immutable graphs, so snapshots are cheap references.
export interface History<T> {
  push(prev: T): void
  undo(current: T): T | null
  redo(): T | null
}

export function createHistory<T>(cap = 50): History<T> {
  const past: T[] = []
  const future: T[] = []
  return {
    push(prev) {
      past.push(prev)
      if (past.length > cap) past.shift()
      future.length = 0
    },
    undo(current) {
      const prev = past.pop()
      if (prev === undefined) return null
      future.push(current)
      return prev
    },
    redo() {
      const next = future.pop()
      if (next === undefined) return null
      past.push(next)
      return next
    },
  }
}
