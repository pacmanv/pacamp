import { useState, type CSSProperties } from 'react'

interface RangeSliderProps {
  label: string
  /** 0 to `max`. */
  value: number
  max: number
  /** Spoken value, such as "70%" or "1:23". */
  describe: (value: number) => string
  className: string
  disabled?: boolean
  /** Fires continuously while dragging. */
  onChange?: (value: number) => void
  /** Fires once, when the user lets go. */
  onCommit?: (value: number) => void
}

/**
 * A native range input, so keyboard, touch and screen readers work as usual.
 * The skins draw the track and thumb in CSS from --fill.
 */
export function RangeSlider({
  label,
  value,
  max,
  describe,
  className,
  disabled = false,
  onChange,
  onCommit,
}: RangeSliderProps) {
  // While dragging, the thumb follows the pointer instead of the playhead.
  const [draft, setDraft] = useState<number | null>(null)
  const shown = Math.min(draft ?? value, max)

  const commit = (): void => {
    if (draft === null) return
    onCommit?.(draft)
    setDraft(null)
  }

  return (
    <input
      type="range"
      aria-label={label}
      aria-valuetext={describe(shown)}
      min={0}
      max={max}
      step="any"
      value={shown}
      disabled={disabled}
      onChange={(event) => {
        const next = event.currentTarget.valueAsNumber
        setDraft(next)
        onChange?.(next)
      }}
      onPointerUp={commit}
      onPointerCancel={() => setDraft(null)}
      onKeyUp={commit}
      onBlur={commit}
      className={`slider ${className}`}
      style={{ '--fill': max > 0 ? shown / max : 0 } as CSSProperties}
    />
  )
}
