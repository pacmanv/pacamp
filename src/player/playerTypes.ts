/**
 * The contract between the UI and whatever is making sound. The windows only
 * know about these types, so the demo synth and Spotify are interchangeable.
 */

export interface Track {
  readonly id: string
  readonly uri: string
  readonly title: string
  readonly artist: string
  readonly durationMs: number
  readonly artUrl?: string
  /** Public page for the track, used for the "open in Spotify" link. */
  readonly externalUrl?: string
  /** Set when Spotify swapped the requested track for a regional equivalent. */
  readonly linkedUri?: string
}

export type TrackSource = 'demo' | 'spotify'

export interface TrackList {
  readonly source: TrackSource
  readonly tracks: readonly Track[]
  /** Spotify playlist URI. Absent for liked songs and demo tracks. */
  readonly contextUri?: string
}

export type PlaybackStatus = 'stopped' | 'playing' | 'paused'

export interface PlaybackSnapshot {
  readonly status: PlaybackStatus
  readonly track: Track | null
  /** Position when the snapshot was taken; see currentPosition(). */
  readonly positionMs: number
  readonly capturedAt: number
  readonly shuffle: boolean
  readonly repeat: boolean
}

export interface PlayerBackend {
  subscribe(listener: () => void): () => void
  getSnapshot(): PlaybackSnapshot
  playFrom(list: TrackList, index: number): Promise<void>
  resume(): Promise<void>
  pause(): Promise<void>
  stop(): Promise<void>
  next(): Promise<void>
  previous(): Promise<void>
  seek(positionMs: number): Promise<void>
  /** 0 to 1. */
  setVolume(volume: number): Promise<void>
  setShuffle(on: boolean): Promise<void>
  setRepeat(on: boolean): Promise<void>
  dispose(): void
}

export const IDLE_SNAPSHOT: PlaybackSnapshot = {
  status: 'stopped',
  track: null,
  positionMs: 0,
  capturedAt: 0,
  shuffle: false,
  repeat: false,
}

/** Backends report position only on changes, so the UI extrapolates from it. */
export function currentPosition(snapshot: PlaybackSnapshot, now: number): number {
  if (snapshot.status !== 'playing') return snapshot.positionMs
  const position = snapshot.positionMs + Math.max(0, now - snapshot.capturedAt)
  return Math.min(position, snapshot.track?.durationMs ?? position)
}

export function isSameTrack(listed: Track, playing: Track | null): boolean {
  if (!playing) return false
  return listed.uri === playing.uri || listed.uri === playing.linkedUri
}
