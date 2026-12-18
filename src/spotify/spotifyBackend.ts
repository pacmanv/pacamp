/** Plays Spotify in this tab through the Web Playback SDK (Premium only). */
import {
  isSameTrack,
  type PlaybackSnapshot,
  type PlayerBackend,
  type Track,
} from '../player/playerTypes'
import { createSnapshotStore } from '../player/snapshotStore'
import {
  pickArtwork,
  setRepeat,
  setShuffle,
  SpotifyApiError,
  startPlayback,
  transferPlayback,
} from './spotifyApi'
import { getAccessToken } from './spotifyAuth'
import { DEVICE_NAME } from './spotifyConfig'
import { loadSpotifySdk } from './spotifySdk'

/** A new device can take a moment to become visible to the Web API. */
const DEVICE_RETRY_DELAYS_MS = [500, 1000, 2000]

const PREMIUM_MESSAGE = 'Streaming in the browser needs a Spotify Premium account.'

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

const isMissing = (error: unknown): boolean =>
  error instanceof SpotifyApiError && error.status === 404

/** A track that was asked for, but that Spotify has not started yet. */
interface PendingStart {
  readonly track: Track | undefined
  /** Set when the user presses Pause or Stop before it starts. */
  cancelled: boolean
}

function toTrack(track: Spotify.Track): Track {
  return {
    id: track.id ?? track.uri,
    uri: track.uri,
    title: track.name,
    artist: track.artists.map((artist) => artist.name).join(', '),
    durationMs: track.duration_ms,
    artUrl: pickArtwork(track.album.images),
    externalUrl: track.id
      ? `https://open.spotify.com/track/${encodeURIComponent(track.id)}`
      : undefined,
    linkedUri: track.linked_from?.uri ?? undefined,
  }
}

export function toSnapshot(state: Spotify.PlaybackState, now: number): PlaybackSnapshot {
  // Spotify has no "stopped" state: paused at zero is what Stop leaves behind.
  const idle = state.position === 0 ? 'stopped' : 'paused'
  return {
    status: state.paused ? idle : 'playing',
    track: state.track_window.current_track ? toTrack(state.track_window.current_track) : null,
    positionMs: state.position,
    capturedAt: now,
    shuffle: state.shuffle,
    repeat: state.repeat_mode !== 0,
  }
}

/** Resolves once this tab is registered as a Spotify Connect device. */
export async function createSpotifyBackend(
  onError: (message: string) => void,
): Promise<PlayerBackend> {
  const sdk = await loadSpotifySdk()
  const store = createSnapshotStore()
  let pending: PendingStart | null = null

  const player = new sdk.Player({
    name: DEVICE_NAME,
    getOAuthToken: (provide) => {
      getAccessToken().then(provide, (error: Error) => onError(error.message))
    },
  })

  // null means playback has moved to another Spotify device.
  player.addListener('player_state_changed', (state: Spotify.PlaybackState | null) => {
    if (!state) return store.update({ status: 'stopped', positionMs: 0 })
    const snapshot = toSnapshot(state, Date.now())
    store.update(snapshot)

    const hasStarted =
      snapshot.status === 'playing' && pending?.track && isSameTrack(pending.track, snapshot.track)
    if (!hasStarted) return
    if (pending?.cancelled) void player.pause()
    pending = null
  })
  player.addListener('autoplay_failed', () =>
    onError('The browser blocked autoplay. Press play to start.'),
  )
  player.addListener('playback_error', ({ message }) => onError(`Playback failed: ${message}`))

  let deviceId = ''
  try {
    deviceId = await connect(player, onError)
  } catch (error) {
    player.disconnect()
    throw error
  }
  // After a network drop the SDK reconnects, possibly under a new ID.
  player.addListener('ready', (device) => {
    deviceId = device.device_id
  })
  player.addListener('not_ready', () => onError('The Spotify player lost its connection.'))

  const pause = (): Promise<void> => {
    if (pending) pending.cancelled = true
    return player.pause()
  }

  return {
    subscribe: store.subscribe,
    getSnapshot: store.get,
    async playFrom(list, index) {
      // Must run inside the click, or mobile browsers keep the audio muted.
      void player.activateElement()
      const request: PendingStart = { track: list.tracks[index], cancelled: false }
      pending = request
      for (const delay of DEVICE_RETRY_DELAYS_MS) {
        try {
          return await startPlayback(deviceId, list, index)
        } catch (error) {
          if (!isMissing(error)) throw error
        }
        await activateDevice(deviceId)
        await wait(delay)
        // The user has picked something else, or paused, in the meantime.
        if (pending !== request || request.cancelled) return
      }
      await startPlayback(deviceId, list, index)
    },
    resume: () => player.resume(),
    pause,
    async stop() {
      await pause()
      await player.seek(0)
    },
    next: () => player.nextTrack(),
    previous: () => player.previousTrack(),
    seek: (positionMs) => player.seek(positionMs),
    setVolume: (volume) => player.setVolume(volume),
    setShuffle: (on) => setShuffle(deviceId, on),
    setRepeat: (on) => setRepeat(deviceId, on),
    dispose: () => player.disconnect(),
  }
}

async function activateDevice(deviceId: string): Promise<void> {
  try {
    await transferPlayback(deviceId)
  } catch (error) {
    // Not registered yet. The caller waits and tries again.
    if (!isMissing(error)) throw error
  }
}

function connect(player: Spotify.Player, onError: (message: string) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    // reject() is ignored after the first result, so later errors use onError.
    const fail = (message: string): void => {
      reject(new Error(message))
      onError(message)
    }
    player.addListener('ready', ({ device_id }) => resolve(device_id))
    player.addListener('account_error', () => fail(PREMIUM_MESSAGE))
    player.addListener('authentication_error', ({ message }) =>
      fail(`Spotify login was rejected: ${message}`),
    )
    player.addListener('initialization_error', ({ message }) =>
      fail(`This browser cannot play Spotify: ${message}`),
    )
    player.connect().then(
      (connected) => {
        if (!connected) fail('Could not connect to Spotify. Try reloading the page.')
      },
      (error: Error) => fail(error.message),
    )
  })
}
