import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { TrackList } from '../player/playerTypes'
import * as api from '../spotify/spotifyApi'
import { createSpotifyBackend } from '../spotify/spotifyBackend'
import { FakeSpotifyPlayer, sdkState, storeTokens } from './fakes'

vi.mock('../spotify/spotifySdk', () => ({
  loadSpotifySdk: async () => ({ Player: FakeSpotifyPlayer }),
}))

const list: TrackList = { source: 'spotify', tracks: [], contextUri: 'spotify:playlist:p' }

beforeEach(() => {
  FakeSpotifyPlayer.failWith = null
})

afterEach(() => {
  vi.useRealTimers()
})

test('mirrors SDK state into snapshots', async () => {
  const backend = await createSpotifyBackend(vi.fn())
  const { latest: player } = FakeSpotifyPlayer
  const listener = vi.fn()
  backend.subscribe(listener)

  player.emit('player_state_changed', sdkState('1', { shuffle: true, repeat_mode: 1 }))
  expect(listener).toHaveBeenCalledOnce()
  expect(backend.getSnapshot()).toMatchObject({
    status: 'playing',
    positionMs: 1000,
    shuffle: true,
    repeat: true,
    track: { title: 'Song 1', artist: 'Band, Guest', artUrl: 'https://i.scdn.co/small' },
  })

  player.emit('player_state_changed', sdkState('1', { paused: true }))
  expect(backend.getSnapshot().status).toBe('paused')
  player.emit('player_state_changed', sdkState('1', { paused: true, position: 0 }))
  expect(backend.getSnapshot().status).toBe('stopped')
})

test('stops when playback moves to another device', async () => {
  const backend = await createSpotifyBackend(vi.fn())
  FakeSpotifyPlayer.latest.emit('player_state_changed', sdkState('1'))
  FakeSpotifyPlayer.latest.emit('player_state_changed', null)
  expect(backend.getSnapshot()).toMatchObject({ status: 'stopped', positionMs: 0 })
})

test('maps the transport onto the SDK', async () => {
  const backend = await createSpotifyBackend(vi.fn())
  const { latest: player } = FakeSpotifyPlayer
  await backend.resume()
  await backend.next()
  await backend.previous()
  await backend.seek(5000)
  await backend.setVolume(0.4)
  await backend.stop()
  backend.dispose()

  expect(player.resume).toHaveBeenCalled()
  expect(player.nextTrack).toHaveBeenCalled()
  expect(player.previousTrack).toHaveBeenCalled()
  expect(player.setVolume).toHaveBeenCalledWith(0.4)
  expect(player.pause).toHaveBeenCalled()
  expect(player.seek.mock.calls).toEqual([[5000], [0]])
  expect(player.disconnect).toHaveBeenCalled()
})

test('makes this tab the active player and retries until Spotify finds it', async () => {
  vi.useFakeTimers()
  const missing = new api.SpotifyApiError('missing', 404)
  const transfer = vi
    .spyOn(api, 'transferPlayback')
    .mockRejectedValueOnce(missing)
    .mockResolvedValue()
  const backend = await createSpotifyBackend(vi.fn())
  const start = vi
    .spyOn(api, 'startPlayback')
    .mockRejectedValueOnce(missing)
    .mockRejectedValueOnce(missing)
    .mockResolvedValueOnce()

  const playing = backend.playFrom(list, 2)
  expect(FakeSpotifyPlayer.latest.activateElement).toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(10_000)
  await playing
  expect(transfer.mock.calls).toEqual([['device-1'], ['device-1']])
  expect(start.mock.calls).toEqual(Array(3).fill(['device-1', list, 2]))
})

test('gives up with the reason when Spotify never finds the player', async () => {
  vi.useFakeTimers()
  const missing = new api.SpotifyApiError('missing', 404)
  vi.spyOn(api, 'transferPlayback').mockRejectedValue(missing)
  vi.spyOn(api, 'startPlayback').mockRejectedValue(missing)
  const backend = await createSpotifyBackend(vi.fn())
  const playing = expect(backend.playFrom(list, 0)).rejects.toThrow('missing')
  await vi.advanceTimersByTimeAsync(10_000)
  await playing
})

test('does not retry other playback failures', async () => {
  const backend = await createSpotifyBackend(vi.fn())
  const start = vi
    .spyOn(api, 'startPlayback')
    .mockRejectedValue(new api.SpotifyApiError('refused', 403))
  await expect(backend.playFrom(list, 0)).rejects.toThrow('refused')
  expect(start).toHaveBeenCalledOnce()
})

test('uses the new device ID after a reconnect', async () => {
  const backend = await createSpotifyBackend(vi.fn())
  const shuffle = vi.spyOn(api, 'setShuffle').mockResolvedValue()
  FakeSpotifyPlayer.latest.emit('ready', { device_id: 'device-2' })
  await backend.setShuffle(true)
  expect(shuffle).toHaveBeenCalledWith('device-2', true)
})

test.each([
  ['account_error', 'Premium'],
  ['authentication_error', 'login was rejected'],
  ['initialization_error', 'cannot play Spotify'],
])('reports %s and disconnects', async (event, message) => {
  FakeSpotifyPlayer.failWith = event
  await expect(createSpotifyBackend(vi.fn())).rejects.toThrow(message)
  expect(FakeSpotifyPlayer.latest.disconnect).toHaveBeenCalled()
})

test('hands the SDK a token, or reports why it cannot', async () => {
  const onError = vi.fn()
  await createSpotifyBackend(onError)
  const { getOAuthToken } = FakeSpotifyPlayer.latest.options

  storeTokens()
  const provide = vi.fn()
  getOAuthToken(provide)
  await vi.waitFor(() => expect(provide).toHaveBeenCalledWith('stored-access'))

  localStorage.clear()
  getOAuthToken(provide)
  await vi.waitFor(() => expect(onError).toHaveBeenCalledWith('Log in to Spotify first.'))
})

test('a newer click cancels the retry of an older one', async () => {
  vi.useFakeTimers()
  const backend = await createSpotifyBackend(vi.fn())
  const start = vi
    .spyOn(api, 'startPlayback')
    .mockRejectedValueOnce(new api.SpotifyApiError('missing', 404))
    .mockResolvedValue()
  vi.spyOn(api, 'transferPlayback').mockResolvedValue()
  const first = backend.playFrom(list, 0)
  await vi.advanceTimersByTimeAsync(100)
  await backend.playFrom(list, 1)
  await vi.advanceTimersByTimeAsync(10_000)
  await first
  expect(start.mock.calls.map(([, , index]) => index)).toEqual([0, 1])
})

test('pausing before Spotify has started the track still silences it', async () => {
  const backend = await createSpotifyBackend(vi.fn())
  const { latest: player } = FakeSpotifyPlayer
  vi.spyOn(api, 'startPlayback').mockResolvedValue()
  const track = { id: '1', uri: 'spotify:track:1', title: '', artist: '', durationMs: 1 }
  await backend.playFrom({ ...list, tracks: [track] }, 0)
  await backend.pause()
  player.emit('player_state_changed', sdkState('1'))
  expect(player.pause).toHaveBeenCalledTimes(2)

  // Only that one start is cancelled; resuming from a phone must still work.
  player.emit('player_state_changed', sdkState('1'))
  expect(player.pause).toHaveBeenCalledTimes(2)
})
