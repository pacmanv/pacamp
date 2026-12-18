import { trackLabel } from '../player/format'
import type { Track } from '../player/playerTypes'
import { SKINS, type SkinId } from '../skins/skins'

interface TopStripProps {
  skin: SkinId
  /** Null hides the skin switch. */
  onToggleSkin: (() => void) | null
  track: Track | null
  /** Errors and hints. Takes the place of the song while shown. */
  notice: string | null
  onDismissNotice: () => void
}

/**
 * Sits above the player: the skin switch, and what is playing with its cover
 * and a link back, which Spotify asks of every app that plays its music.
 */
export function TopStrip({ skin, onToggleSkin, track, notice, onDismissNotice }: TopStripProps) {
  const isAmber = skin === 'amber'
  return (
    <div className="top-strip flex min-h-24 w-full items-center justify-between gap-6 py-3">
      <div role="status" className="min-w-0 flex-1">
        {notice && (
          <button type="button" onClick={onDismissNotice} title="Dismiss" className="notice text-left">
            {notice}
          </button>
        )}
      </div>
      {!notice && track?.externalUrl && (
        <a href={track.externalUrl} target="_blank" rel="noopener noreferrer" className="now-playing flex min-w-0 items-center gap-4">
          {track.artUrl && <img src={track.artUrl} alt="" width={36} height={36} className="size-18" />}
          <span className="min-w-0">
            <span className="block truncate">{trackLabel(track)}</span>
            <span className="now-playing-hint">Open in Spotify</span>
          </span>
        </a>
      )}

      {onToggleSkin && (
        <div className="flex shrink-0 items-center gap-4">
          <span aria-hidden="true" data-on={!isAmber} className="skin-label">
            {SKINS.classic.label}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={isAmber}
            aria-label="Amber skin"
            onClick={onToggleSkin}
            className="skin-switch h-10 w-22"
          >
            <i aria-hidden="true" />
          </button>
          <span aria-hidden="true" data-on={isAmber} className="skin-label">
            {SKINS.amber.label}
          </span>
        </div>
      )}
    </div>
  )
}
