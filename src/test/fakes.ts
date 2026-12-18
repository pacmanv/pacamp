import { vi } from 'vitest'

export const CLIENT_ID = 'test-client-id'
export const TOKEN_KEY = 'pacamp.spotify.tokens'

/** Puts a session in storage, as if the user had logged in earlier. */
export function storeTokens(expiresInMs = 3_600_000): void {
  localStorage.setItem(
    TOKEN_KEY,
    JSON.stringify({
      accessToken: 'stored-access',
      refreshToken: 'stored-refresh',
      expiresAt: Date.now() + expiresInMs,
    }),
  )
}

export const json = (body: unknown, status = 200, headers: HeadersInit = {}): Response =>
  new Response(JSON.stringify(body), { status, headers })

export const rawTrack = (id: string, changes: Record<string, unknown> = {}) => ({
  id,
  uri: `spotify:track:${id}`,
  type: 'track',
  name: `Song ${id}`,
  duration_ms: 200_000,
  is_local: false,
  artists: [{ name: 'Band' }, { name: 'Guest' }],
  album: { images: [{ url: 'https://i.scdn.co/large' }, { url: 'https://i.scdn.co/small' }] },
  ...changes,
})

type Listener = (payload: unknown) => void

/** Stands in for Spotify.Player. Tests fire SDK events through emit(). */
export class FakeSpotifyPlayer {
  static latest: FakeSpotifyPlayer
  static created = 0
  /** Set to an SDK error event to make connect() fail with it. */
  static failWith: string | null = null

  private readonly listeners = new Map<string, Listener[]>()
  readonly pause = vi.fn(async () => {})
  readonly resume = vi.fn(async () => {})
  readonly seek = vi.fn(async () => {})
  readonly nextTrack = vi.fn(async () => {})
  readonly previousTrack = vi.fn(async () => {})
  readonly setVolume = vi.fn(async () => {})
  readonly activateElement = vi.fn(async () => {})
  readonly disconnect = vi.fn()

  constructor(readonly options: { getOAuthToken: (provide: (token: string) => void) => void }) {
    FakeSpotifyPlayer.latest = this
    FakeSpotifyPlayer.created += 1
  }

  addListener(event: string, listener: Listener): void {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener])
  }

  emit(event: string, payload?: unknown): void {
    this.listeners.get(event)?.forEach((listener) => listener(payload))
  }

  async connect(): Promise<boolean> {
    const { failWith } = FakeSpotifyPlayer
    if (failWith) this.emit(failWith, { message: 'nope' })
    else this.emit('ready', { device_id: 'device-1' })
    return true
  }
}

export const sdkState = (id: string, changes: Record<string, unknown> = {}) => ({
  paused: false,
  position: 1000,
  shuffle: false,
  repeat_mode: 0,
  track_window: {
    current_track: { ...rawTrack(id), linked_from: { uri: null, id: null } },
    previous_tracks: [],
    next_tracks: [],
  },
  ...changes,
})

/** Enough of Web Audio for the demo synth to run silently under jsdom. */
export function stubWebAudio(): void {
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
  })
  const node = () => ({
    gain: param(),
    frequency: param(),
    fftSize: 1024,
    frequencyBinCount: 512,
    connect: (target: unknown) => target,
    disconnect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
    getByteFrequencyData: vi.fn(),
    getByteTimeDomainData: vi.fn(),
  })
  class FakeAudioContext {
    state = 'running'
    currentTime = 0
    sampleRate = 44_100
    destination = node()
    createGain = node
    createAnalyser = node
    createOscillator = node
    createBiquadFilter = node
    createBufferSource = node
    createBuffer = () => ({ getChannelData: () => new Float32Array(16) })
    createMediaStreamSource = vi.fn(node)
    resume = async () => {}
  }
  vi.stubGlobal('AudioContext', FakeAudioContext)
}
