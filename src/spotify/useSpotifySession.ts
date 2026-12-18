import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import type { PlayerBackend } from '../player/playerTypes'
import { isLoggedIn, logout, startLogin, subscribeToAuth } from './spotifyAuth'
import { createSpotifyBackend } from './spotifyBackend'
import { getSpotifyConfig } from './spotifyConfig'

export interface SpotifySession {
  readonly configured: boolean
  readonly loggedIn: boolean
  /** Null until this tab is connected as a Spotify device. */
  readonly backend: PlayerBackend | null
  login(): void
  logout(): void
}

/** Connects the Web Playback SDK while the user is logged in. */
export function useSpotifySession(onError: (message: string) => void): SpotifySession {
  const loggedIn = useSyncExternalStore(subscribeToAuth, isLoggedIn)
  const [backend, setBackend] = useState<PlayerBackend | null>(null)

  useEffect(() => {
    if (!loggedIn) return
    let cancelled = false
    let connected: PlayerBackend | null = null

    const start = (): void => {
      createSpotifyBackend((message) => {
        if (!cancelled) onError(message)
      }).then(
        (created) => {
          if (cancelled) return created.dispose()
          connected = created
          setBackend(created)
        },
        (error: Error) => {
          if (!cancelled) onError(error.message)
        },
      )
    }
    // React's strict mode mounts twice in development. Waiting a tick skips the
    // first, so Spotify never sees a device that disappears again.
    const timer = setTimeout(start, 0)

    return () => {
      cancelled = true
      clearTimeout(timer)
      connected?.dispose()
      setBackend(null)
    }
  }, [loggedIn, onError])

  const login = useCallback(() => {
    startLogin().catch((error: Error) => onError(error.message))
  }, [onError])

  return { configured: getSpotifyConfig() !== null, loggedIn, backend, login, logout }
}
