import { useEffect, useRef, useState } from 'react'
import { getAudioBus } from '../audio/audioBus'
import { SKINS, type SkinId } from '../skins/skins'

interface MiniAnalyzerProps {
  playing: boolean
  skin: SkinId
}

type Display = 'bars' | 'scope' | 'off'
const NEXT_DISPLAY: Readonly<Record<Display, Display>> = { bars: 'scope', scope: 'off', off: 'bars' }

// The classic 76 × 16 display: nineteen bars, three pixels wide with a gap.
const WIDTH = 76
const HEIGHT = 16
const BAR_COUNT = 19
const BAR_PITCH = 4
const BAR_WIDTH = 3
const PEAK_FALL_PER_FRAME = 0.12
const BYTE_MAX = 255

/** Averages FFT bins into bars that widen towards the treble, like hearing does. */
export function toBars(bins: Uint8Array, count: number): number[] {
  const edge = (i: number): number => Math.floor(bins.length ** (i / count))
  return Array.from({ length: count }, (_, i) => {
    const start = Math.min(edge(i), bins.length - 1)
    const end = Math.max(start + 1, edge(i + 1))
    const slice = bins.slice(start, end)
    return slice.reduce((sum, value) => sum + value, 0) / slice.length / BYTE_MAX
  })
}

/** The little spectrum under the clock. Click to switch to a scope, or off. */
export function MiniAnalyzer({ playing, skin }: MiniAnalyzerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [display, setDisplay] = useState<Display>('bars')

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, WIDTH, HEIGHT)
    if (!playing || display === 'off') return

    const { analyser } = getAudioBus()
    const { ramp, peak: peakColor } = SKINS[skin].analyzer
    const colorAt = (level: number): string =>
      ramp[Math.min(ramp.length - 1, Math.floor((level / HEIGHT) * ramp.length))] ?? peakColor
    const bins = new Uint8Array(analyser.frequencyBinCount)
    const samples = new Uint8Array(analyser.fftSize)
    let peaks: readonly number[] = []
    let frame = 0

    const drawBars = (): void => {
      analyser.getByteFrequencyData(bins)
      const levels = toBars(bins, BAR_COUNT).map((level) => Math.round(level * HEIGHT))
      peaks = levels.map((level, i) => Math.max(level, (peaks[i] ?? 0) - PEAK_FALL_PER_FRAME))
      levels.forEach((level, i) => {
        for (let y = 0; y < level; y += 1) {
          ctx.fillStyle = colorAt(y)
          ctx.fillRect(i * BAR_PITCH, HEIGHT - 1 - y, BAR_WIDTH, 1)
        }
        const peak = Math.round(peaks[i] ?? 0)
        if (peak > 0) {
          ctx.fillStyle = peakColor
          ctx.fillRect(i * BAR_PITCH, HEIGHT - peak, BAR_WIDTH, 1)
        }
      })
    }

    const drawScope = (): void => {
      analyser.getByteTimeDomainData(samples)
      ctx.fillStyle = colorAt(HEIGHT / 2)
      for (let x = 0; x < WIDTH; x += 1) {
        const sample = samples[Math.floor((x / WIDTH) * samples.length)] ?? 0
        ctx.fillRect(x, Math.round((sample / BYTE_MAX) * (HEIGHT - 1)), 1, 1)
      }
    }

    const draw = (): void => {
      ctx.clearRect(0, 0, WIDTH, HEIGHT)
      if (display === 'bars') drawBars()
      else drawScope()
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [playing, skin, display])

  return (
    <button
      type="button"
      aria-label={`Mini display: ${display}. Change it`}
      onClick={() => setDisplay(NEXT_DISPLAY[display])}
      className="mini-analyzer absolute left-15 top-21 h-16 w-76"
    >
      <canvas ref={canvasRef} width={WIDTH} height={HEIGHT} className="size-full" />
    </button>
  )
}
