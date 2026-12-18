/**
 * AVS-style presets. Like the originals, most are a simple shape drawn over a
 * moving, fading copy of the previous frame.
 */
export interface AvsFrame {
  readonly ctx: CanvasRenderingContext2D
  readonly width: number
  readonly height: number
  readonly seconds: number
  /** Waveform samples, -1 to 1. */
  readonly wave: readonly number[]
  /** Frequency bins from low to high, 0 to 1. */
  readonly spectrum: readonly number[]
  readonly bass: number
  readonly treble: number
}

export interface AvsPreset {
  readonly name: string
  readonly draw: (frame: AvsFrame) => void
}

const TAU = Math.PI * 2

/** Redraws the last frame slightly larger, turned and darker. */
function feedback(
  { ctx, width, height }: AvsFrame,
  { zoom, turn, fade }: { zoom: number; turn: number; fade: number },
): void {
  ctx.save()
  ctx.translate(width / 2, height / 2)
  ctx.rotate(turn)
  ctx.scale(zoom, zoom)
  ctx.drawImage(ctx.canvas, -width / 2, -height / 2)
  ctx.restore()
  ctx.fillStyle = `rgb(0 0 0 / ${fade})`
  ctx.fillRect(0, 0, width, height)
}

/** Connects points produced for t = 0…1, the idea behind AVS's SuperScope. */
function superScope(
  ctx: CanvasRenderingContext2D,
  count: number,
  pointAt: (t: number, index: number) => readonly [number, number],
): void {
  ctx.beginPath()
  for (let i = 0; i < count; i += 1) {
    const [x, y] = pointAt(i / Math.max(1, count - 1), i)
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
}

const oscilloscope: AvsPreset = {
  name: 'Oscilloscope Bloom',
  draw(frame) {
    const { ctx, width, height, seconds, wave, bass } = frame
    feedback(frame, { zoom: 1.02 + bass * 0.05, turn: 0, fade: 0.06 })
    ctx.lineWidth = 2 + bass * 3
    ctx.strokeStyle = `hsl(${(seconds * 40) % 360} 100% 65%)`
    superScope(ctx, wave.length, (t, i) => [
      t * width,
      height / 2 + (wave[i] ?? 0) * height * 0.42,
    ])
  },
}

const vectorRing: AvsPreset = {
  name: 'Vector Ring',
  draw(frame) {
    const { ctx, width, height, seconds, wave, bass } = frame
    feedback(frame, { zoom: 1.035, turn: Math.sin(seconds * 0.3) * 0.03, fade: 0.05 })
    const base = Math.min(width, height) * (0.16 + bass * 0.14)
    ctx.lineWidth = 2
    ctx.strokeStyle = `hsl(${(seconds * 25 + 180) % 360} 90% 60%)`
    superScope(ctx, wave.length, (t, i) => {
      const radius = base * (1 + (wave[i] ?? 0) * 0.9)
      const angle = t * TAU + seconds * 0.5
      return [width / 2 + Math.cos(angle) * radius, height / 2 + Math.sin(angle) * radius]
    })
  },
}

const lissajous: AvsPreset = {
  name: 'Lissajous Knot',
  draw(frame) {
    const { ctx, width, height, seconds, wave, bass, treble } = frame
    feedback(frame, { zoom: 0.985, turn: 0.012, fade: 0.08 })
    const size = Math.min(width, height) * (0.3 + bass * 0.15)
    ctx.lineWidth = 1.5
    ctx.strokeStyle = `hsl(${(seconds * 60) % 360} 95% ${55 + treble * 35}%)`
    superScope(ctx, wave.length, (t, i) => {
      const wobble = 1 + (wave[i] ?? 0) * 0.5
      return [
        width / 2 + Math.sin(t * TAU * 3 + seconds * 0.7) * size * wobble,
        height / 2 + Math.cos(t * TAU * 2 + seconds * 0.4) * size * wobble,
      ]
    })
  },
}

const spectrumBurst: AvsPreset = {
  name: 'Spectrum Burst',
  draw(frame) {
    const { ctx, width, height, seconds, spectrum, bass } = frame
    feedback(frame, { zoom: 1.015, turn: -0.008, fade: 0.14 })
    const inner = Math.min(width, height) * (0.1 + bass * 0.08)
    const reach = Math.min(width, height) * 0.36
    ctx.lineWidth = 3
    spectrum.forEach((level, i) => {
      const angle = (i / spectrum.length) * TAU + seconds * 0.2
      const outer = inner + level * reach
      ctx.strokeStyle = `hsl(${(i / spectrum.length) * 300 + seconds * 20} 100% 60%)`
      ctx.beginPath()
      ctx.moveTo(width / 2 + Math.cos(angle) * inner, height / 2 + Math.sin(angle) * inner)
      ctx.lineTo(width / 2 + Math.cos(angle) * outer, height / 2 + Math.sin(angle) * outer)
      ctx.stroke()
    })
  },
}

const STAR_COUNT = 220

/** Cheap repeatable pseudo-random number in 0…1 for star placement. */
const scatter = (seed: number): number => {
  const value = Math.sin(seed * 127.1) * 43758.5453
  return value - Math.floor(value)
}

const starfield: AvsPreset = {
  name: 'Beat Starfield',
  draw({ ctx, width, height, seconds, bass }) {
    ctx.fillStyle = 'rgb(0 0 12 / 0.3)'
    ctx.fillRect(0, 0, width, height)
    for (let i = 0; i < STAR_COUNT; i += 1) {
      // Depth runs from 1 (far away) to 0 (at the screen) and wraps around.
      const depth = 1 - ((scatter(i) + seconds * 0.22) % 1)
      const spread = (0.12 / (depth + 0.04)) * Math.max(width, height)
      const x = width / 2 + (scatter(i + 500) - 0.5) * spread
      const y = height / 2 + (scatter(i + 900) - 0.5) * spread
      const size = (1 - depth) * (1.5 + bass * 5)
      ctx.fillStyle = `hsl(${200 + scatter(i + 50) * 80} 100% ${60 + (1 - depth) * 35}%)`
      ctx.fillRect(x, y, size, size)
    }
  },
}

export const AVS_PRESETS: readonly AvsPreset[] = [
  oscilloscope,
  vectorRing,
  lissajous,
  spectrumBurst,
  starfield,
]
