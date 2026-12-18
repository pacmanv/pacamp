import { useCallback, useEffect, useRef, useState } from 'react'
import { DEMO_LIST } from '../audio/demoSongs'
import type { TrackList } from '../player/playerTypes'
import {
  getPlaylists,
  getPlaylistTracks,
  getSavedTracks,
  type Page,
  type Playlist,
} from './spotifyApi'

export type LibraryView =
  | { readonly kind: 'playlists'; readonly playlists: readonly Playlist[] }
  | { readonly kind: 'tracks'; readonly title: string; readonly list: TrackList }

export interface LibraryState {
  readonly view: LibraryView
  readonly loading: boolean
  readonly error: string | null
  readonly total: number
  /** Present while Spotify has more pages to load. */
  readonly loadMore: (() => void) | null
}

export interface Library extends LibraryState {
  showDemo(): void
  showPlaylists(): void
  showLiked(): void
  openPlaylist(playlist: Playlist): void
}

const DEMO_STATE: LibraryState = {
  view: { kind: 'tracks', title: 'Demo tunes', list: DEMO_LIST },
  loading: false,
  error: null,
  total: DEMO_LIST.tracks.length,
  loadMore: null,
}

/** What the playlist window is showing, and how to show something else. */
export function useLibrary(loggedIn: boolean): Library {
  const [state, setState] = useState<LibraryState>(DEMO_STATE)
  // Only the newest request may update the window; slower ones are dropped.
  const latestRequest = useRef(0)

  const load = useCallback(
    <T>(
      fetchPage: (next?: string) => Promise<Page<T>>,
      toView: (items: readonly T[]) => LibraryView,
      loaded: readonly T[] = [],
      next?: string,
    ): void => {
      latestRequest.current += 1
      const requestId = latestRequest.current
      const isCurrent = (): boolean => requestId === latestRequest.current

      setState((previous) => ({
        ...(next ? previous : { ...previous, view: toView([]), total: 0 }),
        loading: true,
        error: null,
        loadMore: null,
      }))

      fetchPage(next).then(
        (page) => {
          if (!isCurrent()) return
          const items = [...loaded, ...page.items]
          const { next: following } = page
          setState({
            view: toView(items),
            loading: false,
            error: null,
            total: page.total,
            loadMore: following ? () => load(fetchPage, toView, items, following) : null,
          })
        },
        (error: Error) => {
          if (!isCurrent()) return
          setState((previous) => ({
            ...previous,
            loading: false,
            error: error.message,
            // Doubles as a retry button.
            loadMore: () => load(fetchPage, toView, loaded, next),
          }))
        },
      )
    },
    [],
  )

  const showDemo = useCallback(() => {
    latestRequest.current += 1
    setState(DEMO_STATE)
  }, [])

  const showPlaylists = useCallback(() => {
    load(getPlaylists, (playlists) => ({ kind: 'playlists', playlists }))
  }, [load])

  const showLiked = useCallback(() => {
    load(getSavedTracks, (tracks) => ({
      kind: 'tracks',
      title: 'Liked songs',
      list: { source: 'spotify', tracks },
    }))
  }, [load])

  const openPlaylist = useCallback(
    (playlist: Playlist) => {
      load(
        (next) => getPlaylistTracks(playlist.id, next),
        (tracks) => ({
          kind: 'tracks',
          title: playlist.name,
          list: { source: 'spotify', tracks, contextUri: playlist.uri },
        }),
      )
    },
    [load],
  )

  useEffect(() => {
    if (loggedIn) showPlaylists()
    else showDemo()
  }, [loggedIn, showPlaylists, showDemo])

  return { ...state, showDemo, showPlaylists, showLiked, openPlaylist }
}
