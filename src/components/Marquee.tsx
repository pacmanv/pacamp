import type { CSSProperties } from 'react'
import { LedText, ledTextWidth } from './LedText'

interface MarqueeProps {
  text: string
  /** Visible width in native skin pixels. */
  width: number
}

const SEPARATOR = '  ***  '
const PIXELS_PER_SECOND = 25

/** The song title. Scrolls pixel by pixel, but only when it does not fit. */
export function Marquee({ text, width }: MarqueeProps) {
  if (ledTextWidth(text) <= width) return <LedText text={text} />

  // Two copies back to back make the loop seamless.
  const loop = `${text}${SEPARATOR}`
  const distance = ledTextWidth(loop)
  const style = {
    '--distance': distance,
    animationDuration: `${distance / PIXELS_PER_SECOND}s`,
    animationTimingFunction: `steps(${distance})`,
  } as CSSProperties

  return (
    // Keyed by text so a new song starts scrolling from its first letter.
    <div key={text} className="marquee" style={style}>
      <LedText text={loop} />
      <span aria-hidden="true">
        <LedText text={loop} />
      </span>
    </div>
  )
}
