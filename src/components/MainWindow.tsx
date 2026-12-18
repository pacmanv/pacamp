import { formatDuration, trackLabel } from '../player/format'
import type { DesktopWindow } from '../desktop/useDesktopWindow'
import type { TrackList } from '../player/playerTypes'
import type { Player } from '../player/usePlayer'
import type { SkinId } from '../skins/skins'
import { Icon, type IconName } from './Icons'
import { LedText } from './LedText'
import { Marquee } from './Marquee'
import { MiniAnalyzer } from './MiniAnalyzer'
import { RangeSlider } from './RangeSlider'
import { TimeDisplay } from './TimeDisplay'
import { WindowButtons } from './WindowButtons'
import { WindowFrame } from './WindowFrame'

interface MainWindowProps {
  player: Player
  positionMs: number
  skin: SkinId
  /** Started by Play when nothing is loaded yet. */
  fallbackList: TrackList
  eqOpen: boolean
  playlistOpen: boolean
  visualizerOpen: boolean
  onToggleEq: () => void
  onTogglePlaylist: () => void
  onToggleVisualizer: () => void
  onBrowse: () => void
  /** Set in the floating desktop window, which needs its own window buttons. */
  desktop: DesktopWindow | null
}

const TITLE_WIDTH = 154
const IDLE_TITLE = 'PacAmp - press play'

/**
 * Nominal figures for the retro readout. Spotify's web player streams up to
 * 256 kbps at 44.1 kHz and does not report the live rate. The demo tunes are
 * generated on the fly, so they have no bitrate.
 */
const STREAM_INFO = {
  spotify: { kbps: '256', khz: '44' },
  demo: { kbps: '---', khz: '44' },
} as const

const percent = (value: number): string => `${Math.round(value * 100)}%`

/** Positions follow the original 275 × 116 pixel layout; see index.css. */
export function MainWindow({
  player,
  positionMs,
  skin,
  fallbackList,
  eqOpen,
  playlistOpen,
  visualizerOpen,
  onToggleEq,
  onTogglePlaylist,
  onToggleVisualizer,
  onBrowse,
  desktop,
}: MainWindowProps) {
  const { snapshot, volume } = player
  const { status, track, shuffle, repeat } = snapshot
  const durationMs = track?.durationMs ?? 0
  const active = status !== 'stopped'
  const info = STREAM_INFO[player.source]
  const title = track ? `${trackLabel(track)} (${formatDuration(durationMs)})` : IDLE_TITLE

  const transport: readonly { icon: IconName; label: string; left: string; run: () => void }[] = [
    { icon: 'previous', label: 'Previous track', left: 'left-16', run: player.previous },
    { icon: 'play', label: 'Play', left: 'left-39', run: () => player.play(fallbackList) },
    { icon: 'pause', label: 'Pause', left: 'left-62', run: player.pause },
    { icon: 'stop', label: 'Stop', left: 'left-85', run: player.stop },
    { icon: 'next', label: 'Next track', left: 'left-108', run: player.next },
  ]

  return (
    <WindowFrame
      title="PacAmp"
      className="main-window h-116 w-275"
      controls={desktop && <WindowButtons desktop={desktop} />}
    >
      <div className="lcd clock-panel absolute left-9 top-22 h-43 w-94">
        <div aria-hidden="true" className="clutter-bar">
          OAIDV
        </div>
        <PlayIndicator status={status} />
        <TimeDisplay positionMs={positionMs} status={status} />
        <MiniAnalyzer playing={status === 'playing'} skin={skin} />
      </div>

      <div className="lcd absolute left-109 top-23 flex h-13 w-158 items-center overflow-hidden px-2">
        <Marquee text={title} width={TITLE_WIDTH} />
      </div>

      <Readout value={active ? info.kbps : '0'} unit="kbps" className="left-109" box="w-19" />
      <Readout value={active ? info.khz : '0'} unit="kHz" className="left-154" box="w-15" />
      <div className="channels absolute left-211 top-41 flex h-10 w-56 items-center justify-between">
        <span>mono</span>
        <span data-on={active}>stereo</span>
      </div>

      <RangeSlider
        label="Volume"
        value={volume}
        max={1}
        describe={percent}
        onChange={player.setVolume}
        className="volume-slider absolute left-107 top-57 h-13 w-68"
      />
      {/* Balance is part of the look only: Spotify's SDK cannot pan. */}
      <div aria-hidden="true" className="balance-art absolute left-177 top-57 h-13 w-38">
        <i />
      </div>
      <ToggleButton on={eqOpen} onClick={onToggleEq} name="Equalizer" className="left-218 top-58 h-12 w-24">
        EQ
      </ToggleButton>
      <ToggleButton on={playlistOpen} onClick={onTogglePlaylist} name="Playlist" className="left-243 top-58 h-12 w-24">
        PL
      </ToggleButton>

      <RangeSlider
        label="Seek"
        value={positionMs}
        max={durationMs}
        describe={formatDuration}
        disabled={!track}
        onCommit={player.seek}
        className="seek-slider absolute left-16 top-72 h-10 w-249"
      />

      {transport.map(({ icon, label, left, run }) => (
        <button
          key={icon}
          type="button"
          aria-label={label}
          onClick={run}
          className={`button absolute top-88 h-18 w-22 ${left}`}
        >
          <Icon name={icon} className="w-11" />
        </button>
      ))}
      <button
        type="button"
        aria-label="Browse playlists"
        title="Browse playlists"
        onClick={onBrowse}
        className="button absolute left-136 top-88 h-17 w-24"
      >
        <Icon name="eject" className="w-11" />
      </button>

      <ToggleButton on={shuffle} onClick={player.toggleShuffle} name="Shuffle" className="left-165 top-90 h-13 w-46">
        SHUFFLE
      </ToggleButton>
      <ToggleButton on={repeat} onClick={player.toggleRepeat} name="Repeat" className="left-213 top-90 h-13 w-28">
        <Icon name="repeat" className="w-11" />
      </ToggleButton>

      <button
        type="button"
        aria-label="Visualizer"
        aria-pressed={visualizerOpen}
        title="Show or hide the visualizer"
        onClick={onToggleVisualizer}
        className="bolt absolute left-247 top-88 size-20"
      >
        <svg viewBox="0 0 20 20" aria-hidden="true" className="size-full">
          <path className="bolt-plate" d="M10 1l9 9-9 9-9-9z" />
          <path className="bolt-mark" d="M14 3L5 11h4l-3 6 9-8h-4z" />
        </svg>
      </button>
    </WindowFrame>
  )
}

function PlayIndicator({ status }: { status: 'stopped' | 'playing' | 'paused' }) {
  const shapes = {
    playing: 'M3 0l6 4.5L3 9zM0 1h2v2H0z',
    paused: 'M1 0h2v9H1zM6 0h2v9H6z',
    stopped: 'M1 1h7v7H1z',
  }
  return (
    <svg
      viewBox="0 0 9 9"
      role="img"
      aria-label={status}
      shapeRendering="crispEdges"
      className="play-indicator absolute left-17 top-6 size-9"
    >
      <path d={shapes[status]} />
    </svg>
  )
}

interface ReadoutProps {
  value: string
  unit: string
  className: string
  box: string
}

function Readout({ value, unit, className, box }: ReadoutProps) {
  return (
    <div className={`readout absolute top-40 flex h-12 items-center gap-3 ${className}`}>
      <span className={`lcd flex h-12 items-center justify-end px-2 ${box}`}>
        <LedText text={value} />
      </span>
      {unit}
    </div>
  )
}

interface ToggleButtonProps {
  on: boolean
  onClick: () => void
  name: string
  className: string
  children: React.ReactNode
}

function ToggleButton({ on, onClick, name, className, children }: ToggleButtonProps) {
  return (
    <button
      type="button"
      aria-label={name}
      aria-pressed={on}
      onClick={onClick}
      className={`button toggle absolute ${className}`}
    >
      {children}
    </button>
  )
}
