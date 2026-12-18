import { IDLE_SNAPSHOT, type PlaybackSnapshot } from './playerTypes'

/** Minimal observable value, shaped for React's useSyncExternalStore. */
export interface SnapshotStore {
  get(): PlaybackSnapshot
  update(changes: Partial<PlaybackSnapshot>): void
  subscribe(listener: () => void): () => void
}

export function createSnapshotStore(): SnapshotStore {
  const listeners = new Set<() => void>()
  let snapshot = IDLE_SNAPSHOT

  return {
    get: () => snapshot,
    update(changes) {
      snapshot = { ...snapshot, ...changes }
      listeners.forEach((listener) => listener())
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
