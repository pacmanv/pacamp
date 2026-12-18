import { render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { logout } from '../spotify/spotifyAuth'
import {
  CLIENT_ID,
  FakeSpotifyPlayer,
  json,
  rawTrack,
  sdkState,
  storeTokens,
  stubWebAudio,
} from './fakes'

vi.mock('../spotify/spotifySdk', () => ({
  loadSpotifySdk: async () => ({ Player: FakeSpotifyPlayer }),
}))

const fetchMock = vi.fn<typeof fetch>()

const playlistWindow = () => within(screen.getByRole('region', { name: 'PacAmp Playlist' }))
const mainWindow = () => within(screen.getByRole('region', { name: 'PacAmp' }))

/** Answers like Spotify would for an account with one playlist. */
function spotifyServer(input: RequestInfo | URL): Promise<Response> {
  const url = String(input)
  if (url.includes('/me/playlists')) {
    const items = [{ id: 'p', uri: 'spotify:playlist:p', name: 'Road Trip', items: { total: 3 } }]
    return Promise.resolve(json({ total: 1, next: null, items }))
  }
  if (url.includes('offset=2')) {
    return Promise.resolve(json({ total: 3, next: null, items: [{ item: rawTrack('3') }] }))
  }
  if (url.includes('/playlists/p/items')) {
    const next = 'https://api.spotify.com/v1/playlists/p/items?offset=2'
    const items = [{ item: rawTrack('1') }, { item: rawTrack('2') }]
    return Promise.resolve(json({ total: 3, next, items }))
  }
  if (url.includes('/me/tracks')) return Promise.resolve(json({ error: {} }, 500))
  return Promise.resolve(new Response(null, { status: 204 }))
}

beforeEach(() => {
  stubWebAudio()
  fetchMock.mockReset().mockImplementation(spotifyServer)
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('VITE_SPOTIFY_CLIENT_ID', CLIENT_ID)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  FakeSpotifyPlayer.failWith = null
})

afterEach(() => {
  logout()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

test('starts in the green skin, switches to amber and remembers it', async () => {
  const user = userEvent.setup()
  const { container, unmount } = render(<App />)
  expect(container.firstChild).toHaveAttribute('data-skin', 'classic')

  await user.click(screen.getByRole('switch', { name: 'Amber skin' }))
  expect(container.firstChild).toHaveAttribute('data-skin', 'amber')

  unmount()
  expect(render(<App />).container.firstChild).toHaveAttribute('data-skin', 'amber')
})

test('plays, pauses and stops a demo tune without a Spotify account', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(mainWindow().getByRole('button', { name: 'Play' }))
  expect(await screen.findByRole('img', { name: 'playing' })).toBeInTheDocument()
  expect(playlistWindow().getByRole('button', { name: /Llama Drive/ })).toHaveAttribute('aria-current')

  await user.click(mainWindow().getByRole('button', { name: 'Pause' }))
  expect(await screen.findByRole('img', { name: 'paused' })).toBeInTheDocument()
  await user.click(mainWindow().getByRole('button', { name: 'Stop' }))
  expect(await screen.findByRole('img', { name: 'stopped' })).toBeInTheDocument()
})

test('toggles the equalizer, playlist and visualizer windows', async () => {
  const user = userEvent.setup()
  render(<App />)
  const isOpen = (name: string) => screen.queryByRole('region', { name }) !== null

  await user.click(mainWindow().getByRole('button', { name: 'Equalizer' }))
  expect(isOpen('PacAmp Equalizer')).toBe(false)
  await user.click(screen.getByRole('button', { name: 'Close PacAmp Playlist' }))
  expect(isOpen('PacAmp Playlist')).toBe(false)
  await user.click(mainWindow().getByRole('button', { name: 'Browse playlists' }))
  expect(isOpen('PacAmp Playlist')).toBe(true)

  await user.click(mainWindow().getByRole('button', { name: 'Visualizer' }))
  expect(isOpen('PacAmp Visualizer')).toBe(true)
  // jsdom has no WebGL, so this also covers the unsupported-browser message.
  expect(await screen.findByRole('alert')).toHaveTextContent(/WebGL 2/)
})

test('says how to set up Spotify when there is no Client ID', async () => {
  vi.stubEnv('VITE_SPOTIFY_CLIENT_ID', '')
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('button', { name: 'Log in to Spotify' }))
  expect(await screen.findByText(/VITE_SPOTIFY_CLIENT_ID/)).toBeInTheDocument()
})

test('browses a Spotify playlist, loads more and plays a track', async () => {
  storeTokens()
  const user = userEvent.setup()
  render(<App />)

  await user.click(await screen.findByRole('button', { name: /Road Trip/ }))
  const second = await screen.findByRole('button', { name: /2\. Band, Guest - Song 2/ })
  expect(playlistWindow().getByText('2 of 3')).toBeInTheDocument()
  await user.click(playlistWindow().getByRole('button', { name: 'Load more' }))
  expect(await screen.findByRole('button', { name: /3\. Band, Guest - Song 3/ })).toBeInTheDocument()

  await user.click(second)
  await waitFor(() => {
    const play = fetchMock.mock.calls.find(([url]) => String(url).includes('/me/player/play'))
    expect(JSON.parse(String(play?.[1]?.body))).toEqual({
      context_uri: 'spotify:playlist:p',
      offset: { uri: 'spotify:track:2' },
    })
  })

  FakeSpotifyPlayer.latest.emit('player_state_changed', sdkState('2'))
  expect(await screen.findByRole('link', { name: /Open in Spotify/ })).toHaveAttribute(
    'href',
    'https://open.spotify.com/track/2',
  )
  expect(screen.getByText('256')).toBeInTheDocument()

  await user.click(mainWindow().getByRole('button', { name: 'Next track' }))
  expect(FakeSpotifyPlayer.latest.nextTrack).toHaveBeenCalled()
})

test('shows library errors with a way to retry', async () => {
  storeTokens()
  const user = userEvent.setup()
  render(<App />)
  await screen.findByRole('button', { name: /Road Trip/ })
  await user.click(screen.getByRole('button', { name: 'LIKED' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('HTTP 500')

  fetchMock.mockResolvedValue(json({ total: 1, next: null, items: [{ track: rawTrack('7') }] }))
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('button', { name: /Song 7/ })).toBeInTheDocument()
})

test('logging out disconnects Spotify and returns to the demo tunes', async () => {
  storeTokens()
  const user = userEvent.setup()
  render(<App />)
  await screen.findByRole('button', { name: /Road Trip/ })
  await user.click(screen.getByRole('button', { name: 'Log out of Spotify' }))
  expect(await screen.findByRole('button', { name: /Llama Drive/ })).toBeInTheDocument()
  expect(FakeSpotifyPlayer.latest.disconnect).toHaveBeenCalled()
})

test('registers only one Spotify device, even in strict mode', async () => {
  storeTokens()
  FakeSpotifyPlayer.created = 0
  render(<App />, { wrapper: StrictMode })
  await screen.findByRole('button', { name: /Road Trip/ })
  await waitFor(() => expect(FakeSpotifyPlayer.created).toBe(1))
})

test('tells free accounts that streaming needs Premium', async () => {
  storeTokens()
  FakeSpotifyPlayer.failWith = 'account_error'
  render(<App />)
  expect(await screen.findByText(/needs a Spotify Premium account/)).toBeInTheDocument()
})
