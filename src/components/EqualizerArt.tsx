import type { CSSProperties } from 'react'
import { WindowFrame } from './WindowFrame'

interface EqualizerArtProps {
  onClose: () => void
}

interface Band {
  readonly label: string
  /** Gain from -1 (-12 dB) to 1 (+12 dB). */
  readonly gain: number
  /** Track color in the classic skin, which tints each band by its gain. */
  readonly tint: string
}

const PREAMP: Band = { label: 'PREAMP', gain: 0, tint: '#d8cc3c' }

// Read off the reference screenshot.
const BANDS: readonly Band[] = [
  { label: '60', gain: 0.22, tint: '#d8cc3c' },
  { label: '170', gain: 0.52, tint: '#c8732b' },
  { label: '310', gain: 0.24, tint: '#d8cc3c' },
  { label: '600', gain: -0.22, tint: '#b9d63a' },
  { label: '1K', gain: -0.16, tint: '#b9d63a' },
  { label: '3K', gain: 0.06, tint: '#d8cc3c' },
  { label: '6K', gain: 0.22, tint: '#d8cc3c' },
  { label: '12K', gain: 0.46, tint: '#cf8a30' },
  { label: '14K', gain: 0.6, tint: '#c8732b' },
  { label: '16K', gain: 0.7, tint: '#c9502a' },
]

const FIRST_BAND_X = 77
const BAND_PITCH = 18
const PREAMP_X = 20

const CURVE_WIDTH = 113
const CURVE_HEIGHT = 19

/** A smooth line through the band gains for the little graph. */
function curvePath(bands: readonly Band[]): string {
  const step = CURVE_WIDTH / (bands.length - 1)
  const points = bands.map(({ gain }, i) => ({ x: i * step, y: (1 - gain) * (CURVE_HEIGHT / 2) }))
  return points.reduce((path, { x, y }, i) => {
    const before = points[i - 1]
    if (!before) return `M${x} ${y}`
    const middle = (before.x + x) / 2
    return `${path}C${middle} ${before.y} ${middle} ${y} ${x} ${y}`
  }, '')
}

/** Decoration only in V1: nothing here touches the sound. */
export function EqualizerArt({ onClose }: EqualizerArtProps) {
  return (
    <WindowFrame title="PacAmp Equalizer" className="eq-window h-116 w-275" onClose={onClose}>
      <p className="sr-only">Decorative equalizer. It does not change the sound.</p>
      <div aria-hidden="true">
        <span className="button toggle absolute left-14 top-18 h-12 w-25" data-on="true">
          ON
        </span>
        <span className="button toggle absolute left-40 top-18 h-12 w-32">AUTO</span>
        <span className="button absolute left-217 top-18 h-12 w-44">PRESETS</span>

        <svg viewBox={`0 0 ${CURVE_WIDTH} ${CURVE_HEIGHT}`} className="eq-graph absolute left-86 top-17 h-19 w-113">
          {BANDS.map(({ label }, i) => (
            <path key={label} className="eq-grid" d={`M${2.5 + i * 12} 0v${CURVE_HEIGHT}`} />
          ))}
          <path className="eq-zero" d={`M0 ${CURVE_HEIGHT / 2}h${CURVE_WIDTH}`} />
          <path className="eq-curve" d={curvePath(BANDS)} />
        </svg>

        <div className="eq-scale absolute left-42 top-34 flex h-72 w-30 flex-col justify-between text-right">
          <span>+12 db</span>
          <span>+0 db</span>
          <span>-12 db</span>
        </div>
        <div className="eq-ticks absolute left-72 top-39 h-60 w-190" />
        <div className="eq-ticks absolute left-15 top-39 h-60 w-26" />

        <EqBand band={PREAMP} x={PREAMP_X} />
        {BANDS.map((band, i) => (
          <EqBand key={band.label} band={band} x={FIRST_BAND_X + i * BAND_PITCH} />
        ))}
      </div>
    </WindowFrame>
  )
}

function EqBand({ band, x }: { band: Band; x: number }) {
  const style = {
    left: `calc(var(--px) * ${x})`,
    '--gain': band.gain,
    '--tint': band.tint,
  } as CSSProperties
  return (
    <div className="eq-band absolute top-38 h-63 w-14" style={style}>
      <i className="eq-lit" />
      <i className="eq-thumb" />
      <span className="eq-label">{band.label}</span>
    </div>
  )
}
