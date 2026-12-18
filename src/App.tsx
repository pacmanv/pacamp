import { useCallback, useEffect, useState } from 'react'
import { DEMO_LIST } from './audio/demoSongs'
import { useVisualizerSignal } from './audio/useVisualizerSignal'
import { EqualizerArt } from './components/EqualizerArt'
import { MainWindow } from './components/MainWindow'
import { PlaylistWindow } from './components/PlaylistWindow'
import { TopStrip } from './components/TopStrip'
import { useDesktopWindow } from './desktop/useDesktopWindow'
import { usePlaybackPosition } from './player/usePlaybackPosition'
import { usePlayer } from './player/usePlayer'
import { readSkin, saveSkin, type SkinId } from './skins/skins'
import { useLibrary } from './spotify/useLibrary'
import { useSpotifySession } from './spotify/useSpotifySession'
import { VisualizerWindow } from './visualizer/VisualizerWindow'

interface AppProps {
  /** A login problem found before the first render. */
  initialNotice?: string | null
}

const NOTICE_MS = 10_000
/** Wide enough for the visualizer to dock beside the player. */
const ROOMY_AND_ANIMATED = '(min-width: 1124px) and (prefers-reduced-motion: no-preference)'

export function App({ initialNotice = null }: AppProps) {
  const [skin, setSkin] = useState<SkinId>(readSkin)
  const [notice, setNotice] = useState(initialNotice)
  const [eqOpen, setEqOpen] = useState(true)
  const [playlistOpen, setPlaylistOpen] = useState(true)
  const [visualizerOpen, setVisualizerOpen] = useState(
    () => window.matchMedia?.(ROOMY_AND_ANIMATED).matches ?? false,
  )

  const session = useSpotifySession(setNotice)
  const library = useLibrary(session.loggedIn)
  const player = usePlayer(session.backend, setNotice)
  const positionMs = usePlaybackPosition(player.snapshot)
  const signal = useVisualizerSignal(player.source, player.snapshot.status, setNotice)

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  const toggleSkin = useCallback((): void => {
    setSkin((current) => (current === 'amber' ? 'classic' : 'amber'))
  }, [])
  useEffect(() => saveSkin(skin), [skin])

  const desktop = useDesktopWindow(toggleSkin)
  const toggleVisualizer = (): void => setVisualizerOpen((open) => !open)

  const browse = (): void => {
    setPlaylistOpen(true)
    if (session.loggedIn) library.showPlaylists()
    else library.showDemo()
  }

  const { view } = library
  const fallbackList = view.kind === 'tracks' ? view.list : DEMO_LIST

  const { track } = player.snapshot
  // The floating window has a menu for skins, so this only appears with news.
  const showStrip = !desktop || notice !== null || track?.externalUrl !== undefined
  const strip = showStrip && (
    <TopStrip
      skin={skin}
      onToggleSkin={desktop ? null : toggleSkin}
      track={track}
      notice={notice}
      onDismissNotice={() => setNotice(null)}
    />
  )

  return (
    <div ref={desktop?.rootRef} data-skin={skin} className="page flex min-h-dvh flex-col items-center">
      <h1 className="sr-only">PacAmp</h1>
      <main className="layout flex flex-1 flex-col">
        {!desktop && strip}
        <div
          className={
            desktop
              ? 'flex items-start'
              : 'flex flex-1 flex-col items-center min-[1124px]:flex-row min-[1124px]:items-stretch min-[1124px]:justify-center'
          }
        >
          <div className="flex flex-1 flex-col min-[1124px]:flex-none">
            <MainWindow
              player={player}
              positionMs={positionMs}
              skin={skin}
              fallbackList={fallbackList}
              eqOpen={eqOpen}
              playlistOpen={playlistOpen}
              visualizerOpen={visualizerOpen}
              onToggleEq={() => setEqOpen(!eqOpen)}
              onTogglePlaylist={() => setPlaylistOpen(!playlistOpen)}
              onToggleVisualizer={toggleVisualizer}
              onBrowse={browse}
              desktop={desktop}
            />
            {eqOpen && <EqualizerArt onClose={() => setEqOpen(false)} />}
            {playlistOpen && (
              <PlaylistWindow
                library={library}
                session={session}
                player={player}
                positionMs={positionMs}
                fallbackList={fallbackList}
                visualizerOpen={visualizerOpen}
                onToggleVisualizer={toggleVisualizer}
                onClose={() => setPlaylistOpen(false)}
              />
            )}
            {desktop && strip}
          </div>
          {visualizerOpen && (
            <VisualizerWindow signal={signal} onClose={() => setVisualizerOpen(false)} />
          )}
        </div>
      </main>
    </div>
  )
}
