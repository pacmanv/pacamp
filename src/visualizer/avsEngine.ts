import type { AudioBus } from '../audio/audioBus'
import { AVS_PRESETS } from './avsPresets'
import type { VisualizerEngine } from './engine'

const WAVE_POINTS = 256
const SPECTRUM_BARS = 64
/** Above this fraction of the range there is little but hiss. */
const USEFUL_SPECTRUM = 0.6
const BYTE_MAX = 255
const BYTE_CENTER = 128

const average = (values: readonly number[]): number =>
  values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length

/** Canvas 2D scopes and geometry in the spirit of Winamp's AVS plug-in. */
export function createAvsEngine({ analyser }: AudioBus): VisualizerEngine {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw new Error('This browser could not create a 2D canvas.')

  const waveBytes = new Uint8Array(analyser.fftSize)
  const spectrumBytes = new Uint8Array(analyser.frequencyBinCount)
  let preset = AVS_PRESETS[0]

  return {
    canvas,
    presetNames: AVS_PRESETS.map(({ name }) => name),
    selectPreset(index) {
      preset = AVS_PRESETS[index] ?? preset
    },
    resize(width, height) {
      canvas.width = Math.max(1, Math.round(width))
      canvas.height = Math.max(1, Math.round(height))
    },
    render(timeMs) {
      analyser.getByteTimeDomainData(waveBytes)
      analyser.getByteFrequencyData(spectrumBytes)

      const wave = Array.from({ length: WAVE_POINTS }, (_, i) => {
        const sample = waveBytes[Math.floor((i / WAVE_POINTS) * waveBytes.length)]
        return ((sample ?? BYTE_CENTER) - BYTE_CENTER) / BYTE_CENTER
      })
      const spectrum = Array.from({ length: SPECTRUM_BARS }, (_, i) => {
        const bin = Math.floor((i / SPECTRUM_BARS) * spectrumBytes.length * USEFUL_SPECTRUM)
        return (spectrumBytes[bin] ?? 0) / BYTE_MAX
      })
      const eighth = SPECTRUM_BARS / 8

      preset?.draw({
        ctx,
        width: canvas.width,
        height: canvas.height,
        seconds: timeMs / 1000,
        wave,
        spectrum,
        bass: average(spectrum.slice(0, eighth / 2)),
        treble: average(spectrum.slice(-eighth * 3)),
      })
    },
    dispose() {
      canvas.remove()
    },
  }
}
