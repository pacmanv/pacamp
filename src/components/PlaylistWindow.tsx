import { formatClock, formatDuration, trackLabel } from '../player/format'
import { isSameTrack, type TrackList } from '../player/playerTypes'
import type { Player } from '../player/usePlayer'
import type { Library } from '../spotify/useLibrary'
import type { SpotifySession } from '../spotify/useSpotifySession'
import { Icon, type IconName } from './Icons'
import { LedText } from './LedText'
import { WindowFrame } from './WindowFrame'

interface PlaylistWindowProps {
  library: Library
  session: SpotifySession
  player: Player
  positionMs: number
  /** Started by Play when nothing is loaded yet. */
  fallbackList: TrackList
  visualizerOpen: boolean
  onToggleVisualizer: () => void
  onClose: () => void
}

/**
 * The docked list. The button row keeps Winamp's layout, but since V1 has no
 * playlist editing the buttons choose what to browse instead.
 */
export function PlaylistWindow({
  library,
  session,
  player,
  positionMs,
  fallbackList,
  visualizerOpen,
  onToggleVisualizer,
  onClose,
}: PlaylistWindowProps) {
  const { view } = library
  const needsLogin = session.loggedIn ? undefined : 'Log in to Spotify first'
  const listMs =
    view.kind === 'tracks' ? view.list.tracks.reduce((sum, track) => sum + track.durationMs, 0) : 0
  const trackMs = player.snapshot.track?.durationMs ?? 0

  return (
    <WindowFrame
      title="PacAmp Playlist"
      className="playlist-window flex min-h-176 w-275 flex-1 flex-col"
      onClose={onClose}
    >
      <div className="playlist-body relative mx-11 mt-6 min-h-0 flex-1">
        <div className="lcd playlist-scroll absolute inset-0 overflow-y-auto" aria-busy={library.loading}>
          <p className="playlist-heading sticky top-0 flex justify-between gap-4 px-3">
            <span className="truncate">
              {view.kind === 'playlists' ? 'Your playlists' : view.title}
            </span>
            <span className="shrink-0">{countLabel(library)}</span>
          </p>
          {view.kind === 'playlists' ? (
            <PlaylistRows library={library} />
          ) : (
            <TrackRows list={view.list} player={player} />
          )}
          <ListFooter library={library} />
        </div>
      </div>

      <div className="relative h-38 shrink-0">
        <button type="button" disabled={!session.loggedIn} title={needsLogin} onClick={library.showPlaylists} className="button menu-button absolute left-11 top-9 h-18 w-25">
          LISTS
        </button>
        <button type="button" disabled={!session.loggedIn} title={needsLogin} onClick={library.showLiked} className="button menu-button absolute left-40 top-9 h-18 w-25">
          LIKED
        </button>
        <button type="button" onClick={library.showDemo} className="button menu-button absolute left-69 top-9 h-18 w-25">
          DEMO
        </button>
        <button type="button" aria-label="Visualizer" aria-pressed={visualizerOpen} onClick={onToggleVisualizer} className="button menu-button absolute left-98 top-9 h-18 w-25">
          VIS
        </button>

        <div className="lcd absolute left-130 top-8 flex h-11 w-93 items-center justify-center">
          <LedText text={`${formatDuration(trackMs)}/${formatDuration(listMs)}`} />
        </div>
        <MiniTransport player={player} fallbackList={fallbackList} />
        <div aria-hidden="true" className="lcd absolute left-188 top-22 flex h-10 w-35 items-center justify-center">
          <LedText text={formatClock(positionMs)} />
        </div>

        <button
          type="button"
          onClick={session.loggedIn ? session.logout : session.login}
          aria-label={session.loggedIn ? 'Log out of Spotify' : 'Log in to Spotify'}
          title={session.loggedIn ? 'Log out of Spotify' : 'Log in to Spotify'}
          className="button menu-button absolute left-229 top-9 h-18 w-27"
        >
          LOG
          <br />
          {session.loggedIn ? 'OUT' : 'IN'}
        </button>
      </div>
    </WindowFrame>
  )
}

function countLabel({ view, total }: Library): string {
  const shown = view.kind === 'playlists' ? view.playlists.length : view.list.tracks.length
  return total > shown ? `${shown} of ${total}` : String(shown)
}

function PlaylistRows({ library }: { library: Library }) {
  if (library.view.kind !== 'playlists') return null
  return (
    <ul>
      {library.view.playlists.map((playlist) => (
        <li key={playlist.id}>
          <button type="button" onClick={() => library.openPlaylist(playlist)} className="playlist-row">
            <span className="truncate">{playlist.name}</span>
            <span>{playlist.trackCount}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function TrackRows({ list, player }: { list: TrackList; player: Player }) {
  return (
    <ol>
      {list.tracks.map((track, index) => {
        const current = isSameTrack(track, player.snapshot.track)
        return (
          // Spotify playlists may hold the same song twice, so the index is needed.
          <li key={`${index}:${track.uri}`}>
            <button
              type="button"
              aria-current={current || undefined}
              onClick={() => player.playFrom(list, index)}
              className="playlist-row"
            >
              <span className="truncate">
                {index + 1}. {trackLabel(track)}
              </span>
              <span>{formatDuration(track.durationMs)}</span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}

/** Loading, error, empty and "more" states, below the rows. */
function ListFooter({ library }: { library: Library }) {
  const { loading, error, loadMore, view } = library
  const isEmpty =
    view.kind === 'playlists' ? view.playlists.length === 0 : view.list.tracks.length === 0

  if (loading) return <p className="playlist-note">Loading…</p>
  return (
    <>
      {error && (
        <p role="alert" className="playlist-note">
          {error}
        </p>
      )}
      {!error && !loadMore && isEmpty && <p className="playlist-note">Nothing here to play.</p>}
      {loadMore && (
        <button type="button" onClick={loadMore} className="playlist-row playlist-more">
          {error ? 'Try again' : 'Load more'}
        </button>
      )}
    </>
  )
}

function MiniTransport({ player, fallbackList }: { player: Player; fallbackList: TrackList }) {
  const buttons: readonly { icon: IconName; label: string; run: () => void }[] = [
    { icon: 'previous', label: 'Previous track', run: player.previous },
    { icon: 'play', label: 'Play', run: () => player.play(fallbackList) },
    { icon: 'pause', label: 'Pause', run: player.pause },
    { icon: 'stop', label: 'Stop', run: player.stop },
    { icon: 'next', label: 'Next track', run: player.next },
  ]
  return (
    <div role="group" aria-label="Mini transport" className="mini-transport absolute left-130 top-22 flex h-10 w-55 items-center justify-between">
      {buttons.map(({ icon, label, run }) => (
        <button key={icon} type="button" aria-label={label} onClick={run} className="flex h-10 w-10 items-center justify-center">
          <Icon name={icon} className="w-7" />
        </button>
      ))}
    </div>
  )
}
