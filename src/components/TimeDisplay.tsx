import { formatClock } from '../player/format'

interface TimeDisplayProps {
  positionMs: number
  /** The clock goes dark when stopped and blinks when paused, as on hi-fi gear. */
  status: 'stopped' | 'playing' | 'paused'
}

/** Seven-segment strokes inside a 9 × 13 digit. */
const SEGMENTS = {
  top: 'M1 0h7v1H1z',
  upperLeft: 'M0 1h1v5H0z',
  upperRight: 'M8 1h1v5H8z',
  middle: 'M1 6h7v1H1z',
  lowerLeft: 'M0 7h1v5H0z',
  lowerRight: 'M8 7h1v5H8z',
  bottom: 'M1 12h7v1H1z',
} as const

type Segment = keyof typeof SEGMENTS

const DIGITS: Readonly<Record<string, readonly Segment[]>> = {
  '0': ['top', 'upperLeft', 'upperRight', 'lowerLeft', 'lowerRight', 'bottom'],
  '1': ['upperRight', 'lowerRight'],
  '2': ['top', 'upperRight', 'middle', 'lowerLeft', 'bottom'],
  '3': ['top', 'upperRight', 'middle', 'lowerRight', 'bottom'],
  '4': ['upperLeft', 'upperRight', 'middle', 'lowerRight'],
  '5': ['top', 'upperLeft', 'middle', 'lowerRight', 'bottom'],
  '6': ['top', 'upperLeft', 'middle', 'lowerLeft', 'lowerRight', 'bottom'],
  '7': ['top', 'upperRight', 'lowerRight'],
  '8': ['top', 'upperLeft', 'upperRight', 'middle', 'lowerLeft', 'lowerRight', 'bottom'],
  '9': ['top', 'upperLeft', 'upperRight', 'middle', 'lowerRight', 'bottom'],
}

/** Where each of the four digits starts; the colon sits in the gap. */
const DIGIT_X = [0, 12, 30, 42]
const COLON = 'M24 3h3v1h-3zM24 8h3v1h-3z'

export function TimeDisplay({ positionMs, status }: TimeDisplayProps) {
  const clock = formatClock(positionMs)
  const digits = [...clock.replace(':', '')]
  return (
    <div
      role="timer"
      aria-label={`Elapsed time ${clock}`}
      data-status={status}
      className="time-display absolute left-39 top-4 h-13 w-51"
    >
      <svg viewBox="0 0 51 13" shapeRendering="crispEdges" aria-hidden="true" className="size-full">
        {digits.map((digit, i) => (
          <g key={DIGIT_X[i]} transform={`translate(${DIGIT_X[i]} 0)`}>
            {DIGITS[digit]?.map((segment) => <path key={segment} d={SEGMENTS[segment]} />)}
          </g>
        ))}
        <path d={COLON} />
      </svg>
    </div>
  )
}
