import { memo } from 'react'
import {
  bitmapPath,
  canRenderAsBitmap,
  CELL_HEIGHT,
  CELL_WIDTH,
  toBitmapText,
} from './bitmapFont'

interface LedTextProps {
  text: string
  className?: string
}

/** Width in native skin pixels, for layout and scrolling. */
export const ledTextWidth = (text: string): number => toBitmapText(text).length * CELL_WIDTH

/** A line of LED lettering. Falls back to a normal font for other scripts. */
export const LedText = memo(function LedText({ text, className = '' }: LedTextProps) {
  if (!canRenderAsBitmap(text)) {
    return <span className={`led-fallback ${className}`}>{text}</span>
  }
  const width = ledTextWidth(text)
  return (
    <span className={`block ${className}`}>
      <span className="sr-only">{text}</span>
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${Math.max(1, width)} ${CELL_HEIGHT}`}
        shapeRendering="crispEdges"
        className="led-text"
        style={{ width: `calc(var(--px) * ${width})` }}
      >
        <path d={bitmapPath(text)} />
      </svg>
    </span>
  )
})
