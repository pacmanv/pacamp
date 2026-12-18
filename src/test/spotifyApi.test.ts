import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Track, TrackList } from '../player/playerTypes'
import {
  buildPlayBody,
  getPlaylists,
  getPlaylistTracks,
  getSavedTracks,
  setRepeat,
  setShuffle,
  startPlayback,
  toTrack,
  transferPlayback,
} from '../spotify/spotifyApi'
import { CLIENT_ID, json, rawTrack, storeTokens } from './fakes'

const fetchMock = vi.fn<typeof fetch>()
const request = (call = 0) => {
  const [url, init] = fetchMock.mock.calls[call] ?? []
  return { url: String(url), init, headers: new Headers(init?.headers) }
}

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('VITE_SPOTIFY_CLIENT_ID', CLIENT_ID)
  storeTokens()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

test('reads playlists with the 2026 "items" count field', async () => {
  fetchMock.mockResolvedValue(
    json({
      total: 2,
      next: null,
      items: [{ id: 'p', uri: 'spotify:playlist:p', name: 'Mix', items: { total: 7 } }, null],
    }),
  )
  await expect(getPlaylists()).resolves.toEqual({
    items: [{ id: 'p', uri: 'spotify:playlist:p', name: 'Mix', trackCount: 7 }],
    total: 2,
    next: null,
  })
  expect(request().url).toBe('https://api.spotify.com/v1/me/playlists?limit=50')
  expect(request().headers.get('Authorization')).toBe('Bearer stored-access')
})

test('reads playlist items from /items and skips what cannot be streamed', async () => {
  fetchMock.mockResolvedValue(
    json({
      total: 5,
      next: 'https://api.spotify.com/v1/playlists/p/items?offset=100',
      items: [
        { item: rawTrack('1') },
        { item: null },
        { item: rawTrack('2', { is_local: true }) },
        { item: rawTrack('3', { type: 'episode' }) },
        { item: rawTrack('4') },
      ],
    }),
  )
  const page = await getPlaylistTracks('p/../x')
  expect(page.items.map((track) => track.id)).toEqual(['1', '4'])
  expect(page.next).toContain('offset=100')
  expect(request().url).toBe('https://api.spotify.com/v1/playlists/p%2F..%2Fx/items?limit=100')
})

test('reads liked songs, following the next link', async () => {
  fetchMock.mockResolvedValue(json({ total: 1, next: null, items: [{ track: rawTrack('9') }] }))
  const next = 'https://api.spotify.com/v1/me/tracks?offset=50&limit=50'
  await expect(getSavedTracks(next)).resolves.toMatchObject({ items: [{ title: 'Song 9' }] })
  expect(request().url).toBe(next)
})

test('never sends the token to another host', async () => {
  await expect(getSavedTracks('https://api.spotify.com.evil.test/v1/me')).rejects.toThrow('Refusing')
  expect(fetchMock).not.toHaveBeenCalled()
})

test('converts a track, joining artists and choosing the small cover', () => {
  expect(toTrack(rawTrack('1'))).toEqual({
    id: '1',
    uri: 'spotify:track:1',
    title: 'Song 1',
    artist: 'Band, Guest',
    durationMs: 200_000,
    artUrl: 'https://i.scdn.co/small',
    externalUrl: 'https://open.spotify.com/track/1',
  })
  const unsafe = rawTrack('1', { album: { images: [{ url: 'javascript:alert(1)' }] } })
  expect(toTrack(unsafe)?.artUrl).toBeUndefined()
})

test('renews the token once after a 401', async () => {
  fetchMock
    .mockResolvedValueOnce(json({}, 401))
    .mockResolvedValueOnce(json({ access_token: 'renewed', expires_in: 3600 }))
    .mockResolvedValueOnce(json({ items: [], total: 0 }))
  await getPlaylists()
  expect(request(2).headers.get('Authorization')).toBe('Bearer renewed')
})

test.each([
  [403, {}, 'Premium'],
  [404, {}, 'could not find'],
  [429, { 'Retry-After': '12' }, 'Try again in 12 s'],
  [429, {}, 'Try again later'],
  [500, {}, 'HTTP 500'],
])('explains HTTP %i', async (status, headers, message) => {
  fetchMock.mockResolvedValue(json({}, status, headers as HeadersInit))
  await expect(getPlaylists()).rejects.toThrow(message)
})

test('tells an unshared playlist apart from a missing player', async () => {
  fetchMock.mockImplementation(async () => json({}, 404))
  await expect(getPlaylistTracks('p')).rejects.toThrow('does not share this playlist')
  await expect(setShuffle('dev', true)).rejects.toThrow('cannot find this player')
})

test('makes this tab the active player without starting the music', async () => {
  fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
  await transferPlayback('dev')
  expect(request().url).toBe('https://api.spotify.com/v1/me/player')
  expect(request().init).toMatchObject({
    method: 'PUT',
    body: JSON.stringify({ device_ids: ['dev'], play: false }),
  })
})

const track = (n: number): Track => ({
  id: String(n),
  uri: `u:${n}`,
  title: String(n),
  artist: '',
  durationMs: 1,
})
const longList: TrackList = { source: 'spotify', tracks: Array.from({ length: 300 }, (_, n) => track(n)) }

test('plays playlists by context, so Spotify can carry on past the loaded page', () => {
  expect(buildPlayBody({ ...longList, contextUri: 'spotify:playlist:p' }, 3)).toEqual({
    context_uri: 'spotify:playlist:p',
    offset: { uri: 'u:3' },
  })
})

test('plays liked songs as a window around the chosen track', () => {
  const body = buildPlayBody(longList, 150) as { uris: string[]; offset: { position: number } }
  expect(body.uris).toHaveLength(100)
  expect(body.uris[body.offset.position]).toBe('u:150')

  const first = buildPlayBody(longList, 0) as { uris: string[]; offset: { position: number } }
  expect(first.offset.position).toBe(0)
  expect(() => buildPlayBody(longList, 999)).toThrow('not in the list')
})

test('targets this device for play, shuffle and repeat', async () => {
  fetchMock.mockImplementation(async () => new Response(null, { status: 204 }))
  await startPlayback('dev', longList, 0)
  await setShuffle('dev', true)
  await setRepeat('dev', true)
  await setRepeat('dev', false)

  const urls = fetchMock.mock.calls.map(([url]) => String(url).split('/me/player/')[1])
  expect(urls).toEqual([
    'play?device_id=dev',
    'shuffle?state=true&device_id=dev',
    'repeat?state=context&device_id=dev',
    'repeat?state=off&device_id=dev',
  ])
  expect(request().init?.method).toBe('PUT')
  expect(request().headers.get('Content-Type')).toBe('application/json')
})
