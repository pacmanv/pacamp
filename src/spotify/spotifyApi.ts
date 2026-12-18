/** The handful of Spotify Web API calls PacAmp needs. */
import type { Track, TrackList } from '../player/playerTypes'
import { getAccessToken } from './spotifyAuth'
import { API_URL } from './spotifyConfig'

export interface Playlist {
  readonly id: string
  readonly uri: string
  readonly name: string
  readonly trackCount: number
}

export interface Page<T> {
  readonly items: readonly T[]
  readonly total: number
  /** URL of the next page, or null on the last one. */
  readonly next: string | null
}

export class SpotifyApiError extends Error {
  override name = 'SpotifyApiError'
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

// ------------------------------------------------------------ response shapes
// Every field is optional: the response is external data and gets checked below.

interface RawImage {
  url?: string
  width?: number | null
}

interface RawTrack {
  id?: string | null
  uri?: string
  type?: string
  name?: string
  duration_ms?: number
  is_local?: boolean
  artists?: { name?: string }[]
  album?: { images?: RawImage[] }
  external_urls?: { spotify?: string }
}

interface RawPlaylist {
  id?: string
  uri?: string
  name?: string
  items?: { total?: number }
}

interface RawPage<T> {
  items?: (T | null)[]
  total?: number
  next?: string | null
}

// ------------------------------------------------------------------- requests

const PLAYLISTS_PER_PAGE = 50
const PLAYLIST_TRACKS_PER_PAGE = 100
const SAVED_TRACKS_PER_PAGE = 50

/** Spotify answers 404 for quite different reasons, depending on the request. */
function describeMissing(url: string): string {
  if (url.startsWith(`${API_URL}/me/player`)) {
    return 'Spotify cannot find this player. Reload the page, wait a few seconds and try again.'
  }
  if (url.startsWith(`${API_URL}/playlists/`)) {
    return 'Spotify does not share this playlist with apps. That is normal for playlists Spotify makes itself. Try one of your own, or LIKED.'
  }
  return 'Spotify could not find that.'
}

function describeFailure(url: string, response: Response): string {
  switch (response.status) {
    case 403:
      return 'Spotify refused that. Check that the account has Premium and is on the app’s user list.'
    case 404:
      return describeMissing(url)
    case 429: {
      const seconds = Number(response.headers.get('Retry-After'))
      return seconds > 0
        ? `Spotify is rate limiting this app. Try again in ${seconds} s.`
        : 'Spotify is rate limiting this app. Try again later.'
    }
    default:
      return `Spotify request failed (HTTP ${response.status}).`
  }
}

async function request(url: string, init: RequestInit = {}): Promise<Response> {
  // "next" links come from responses, so never send the token anywhere else.
  if (!url.startsWith(`${API_URL}/`)) throw new Error('Refusing to call a non-Spotify URL.')

  const send = async (forceRefresh: boolean): Promise<Response> =>
    fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${await getAccessToken({ forceRefresh })}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    })

  const first = await send(false)
  const response = first.status === 401 ? await send(true) : first
  if (!response.ok) throw new SpotifyApiError(describeFailure(url, response), response.status)
  return response
}

async function getPage<Raw, T>(
  url: string,
  convert: (raw: Raw) => T | null,
): Promise<Page<T>> {
  const body = (await (await request(url)).json()) as RawPage<Raw>
  const items = (body.items ?? []).flatMap((raw) => {
    const item = raw === null ? null : convert(raw)
    return item === null ? [] : [item]
  })
  return { items, total: body.total ?? items.length, next: body.next ?? null }
}

// ----------------------------------------------------------------- conversion

/** Album art comes largest first; a small one is plenty for the thumbnail. */
export function pickArtwork(images: readonly RawImage[] = []): string | undefined {
  const url = images.at(-1)?.url
  return url?.startsWith('https://') ? url : undefined
}

/** Null for anything the player cannot stream: podcasts, local files, removed songs. */
export function toTrack(raw: RawTrack | null | undefined): Track | null {
  if (!raw?.id || !raw.uri || !raw.name) return null
  if (raw.type !== 'track' || raw.is_local) return null
  return {
    id: raw.id,
    uri: raw.uri,
    title: raw.name,
    artist: (raw.artists ?? []).flatMap((artist) => artist.name ?? []).join(', '),
    durationMs: raw.duration_ms ?? 0,
    artUrl: pickArtwork(raw.album?.images),
    externalUrl: `https://open.spotify.com/track/${encodeURIComponent(raw.id)}`,
  }
}

function toPlaylist(raw: RawPlaylist): Playlist | null {
  if (!raw.id || !raw.uri) return null
  return {
    id: raw.id,
    uri: raw.uri,
    name: raw.name || 'Untitled playlist',
    trackCount: raw.items?.total ?? 0,
  }
}

// -------------------------------------------------------------------- library

export function getPlaylists(next?: string): Promise<Page<Playlist>> {
  return getPage<RawPlaylist, Playlist>(
    next ?? `${API_URL}/me/playlists?limit=${PLAYLISTS_PER_PAGE}`,
    toPlaylist,
  )
}

export function getPlaylistTracks(playlistId: string, next?: string): Promise<Page<Track>> {
  const firstPage = `${API_URL}/playlists/${encodeURIComponent(playlistId)}/items?limit=${PLAYLIST_TRACKS_PER_PAGE}`
  return getPage<{ item?: RawTrack | null }, Track>(next ?? firstPage, (entry) =>
    toTrack(entry.item),
  )
}

export function getSavedTracks(next?: string): Promise<Page<Track>> {
  return getPage<{ track?: RawTrack | null }, Track>(
    next ?? `${API_URL}/me/tracks?limit=${SAVED_TRACKS_PER_PAGE}`,
    (entry) => toTrack(entry.track),
  )
}

// ------------------------------------------------------------------- playback

/** Liked songs have no playable context, so a slice of them is sent instead. */
const MAX_URIS = 100
const URIS_BEFORE_CURRENT = 20

export function buildPlayBody(list: TrackList, index: number): Record<string, unknown> {
  const uri = list.tracks[index]?.uri
  if (!uri) throw new Error('That track is not in the list any more.')
  if (list.contextUri) return { context_uri: list.contextUri, offset: { uri } }

  const start = Math.max(0, index - URIS_BEFORE_CURRENT)
  return {
    uris: list.tracks.slice(start, start + MAX_URIS).map((track) => track.uri),
    offset: { position: index - start },
  }
}

async function putPlayer(path: string, query: Record<string, string>, body?: unknown) {
  await request(`${API_URL}/me/player/${path}?${new URLSearchParams(query)}`, {
    method: 'PUT',
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}

export const startPlayback = (deviceId: string, list: TrackList, index: number): Promise<void> =>
  putPlayer('play', { device_id: deviceId }, buildPlayBody(list, index))

/** Makes this tab the account's active device. Play commands need one. */
export async function transferPlayback(deviceId: string): Promise<void> {
  await request(`${API_URL}/me/player`, {
    method: 'PUT',
    body: JSON.stringify({ device_ids: [deviceId], play: false }),
  })
}

export const setShuffle = (deviceId: string, on: boolean): Promise<void> =>
  putPlayer('shuffle', { state: String(on), device_id: deviceId })

export const setRepeat = (deviceId: string, on: boolean): Promise<void> =>
  putPlayer('repeat', { state: on ? 'context' : 'off', device_id: deviceId })
