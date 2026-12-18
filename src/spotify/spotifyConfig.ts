export const ACCOUNTS_URL = 'https://accounts.spotify.com'
export const API_URL = 'https://api.spotify.com/v1'
export const SDK_URL = 'https://sdk.scdn.co/spotify-player.js'

/** Name shown in Spotify Connect's device list. */
export const DEVICE_NAME = 'PacAmp'

export const SCOPES = [
  // Web Playback SDK. It checks for the two profile scopes before connecting.
  'streaming',
  'user-read-email',
  'user-read-private',
  // Starting a track, shuffle and repeat.
  'user-modify-playback-state',
  'user-read-playback-state',
  // Playlist window.
  'playlist-read-private',
  'playlist-read-collaborative',
  'user-library-read',
] as const

export interface SpotifyConfig {
  readonly clientId: string
  readonly redirectUri: string
}

/** Returns null until a Client ID is set in .env. */
export function getSpotifyConfig(): SpotifyConfig | null {
  const clientId = import.meta.env.VITE_SPOTIFY_CLIENT_ID?.trim()
  if (!clientId) return null
  const redirectUri =
    import.meta.env.VITE_SPOTIFY_REDIRECT_URI?.trim() || `${window.location.origin}/callback`
  return { clientId, redirectUri }
}
