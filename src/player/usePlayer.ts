import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { createDemoBackend } from './demoBackend'
import type { PlaybackSnapshot, PlayerBackend, TrackList, TrackSource } from './playerTypes'

const VOLUME_KEY = 'pacamp.volume'
const DEFAULT_VOLUME = 0.7

export interface Player {
  readonly snapshot: PlaybackSnapshot
  /** Which backend is in charge of the transport right now. */
  readonly source: TrackSource
  readonly volume: number
  playFrom(list: TrackList, index: number): void
  /** Resumes, or starts the given list when nothing is loaded yet. */
  play(fallback: TrackList): void
  pause(): void
  stop(): void
  next(): void
  previous(): void
  seek(positionMs: number): void
  setVolume(volume: number): void
  toggleShuffle(): void
  toggleRepeat(): void
}

function readVolume(): number {
  const raw = localStorage.getItem(VOLUME_KEY)
  const saved = Number(raw)
  return raw !== null && saved >= 0 && saved <= 1 ? saved : DEFAULT_VOLUME
}

/**
 * Routes the transport to the demo synth or to Spotify. Playing a track from a
 * list switches to that list's backend and silences the other one.
 */
export function usePlayer(
  spotify: PlayerBackend | null,
  onError: (message: string) => void,
): Player {
  const [demo] = useState(() => createDemoBackend())
  const [chosenSource, setChosenSource] = useState<TrackSource>('demo')
  const [volume, setVolumeState] = useState(readVolume)

  // Logging out drops back to the demo without a separate reset.
  const usesSpotify = chosenSource === 'spotify' && spotify !== null
  const backend = usesSpotify ? spotify : demo
  const snapshot = useSyncExternalStore(backend.subscribe, backend.getSnapshot)

  const run = useCallback(
    (action: Promise<void>): void => {
      action.catch((error: unknown) => {
        onError(error instanceof Error ? error.message : 'Playback failed.')
      })
    },
    [onError],
  )

  useEffect(() => () => demo.dispose(), [demo])

  useEffect(() => {
    run(demo.setVolume(volume))
    if (spotify) run(spotify.setVolume(volume))
  }, [demo, spotify, volume, run])

  const playFrom = (list: TrackList, index: number): void => {
    const target = list.source === 'spotify' ? spotify : demo
    if (!target) {
      onError('The Spotify player is not connected yet.')
      return
    }
    // Even when it looks idle: the other backend may be just about to start.
    if (target !== backend) run(backend.pause())
    setChosenSource(list.source)
    run(target.playFrom(list, index))
  }

  return {
    snapshot,
    source: usesSpotify ? 'spotify' : 'demo',
    volume,
    playFrom,
    play(fallback) {
      if (snapshot.track) run(backend.resume())
      else if (fallback.tracks.length > 0) playFrom(fallback, 0)
      else onError('Pick a playlist first.')
    },
    pause: () => run(backend.pause()),
    stop: () => run(backend.stop()),
    next: () => run(backend.next()),
    previous: () => run(backend.previous()),
    seek: (positionMs) => run(backend.seek(positionMs)),
    setVolume(next) {
      localStorage.setItem(VOLUME_KEY, String(next))
      setVolumeState(next)
    },
    toggleShuffle: () => run(backend.setShuffle(!snapshot.shuffle)),
    toggleRepeat: () => run(backend.setRepeat(!snapshot.repeat)),
  }
}
