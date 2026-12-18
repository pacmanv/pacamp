import butterchurn from 'butterchurn'
import butterchurnPresets from 'butterchurn-presets'
import type { AudioBus } from '../audio/audioBus'
import type { VisualizerEngine } from './engine'

/** Presets are heavy shaders, so very dense screens are rendered a bit softer. */
const MAX_PIXEL_RATIO = 1.5
const BLEND_SECONDS = 2
const INITIAL_SIZE = 256
/** Listed first, so the window opens on something lively. */
const OPENING_PRESET = 'Flexi, martin + geiss - dedicated to the sherwin maxawow'

/** MilkDrop presets, rendered with WebGL 2 by Butterchurn. */
export function createMilkdropEngine({ context, visualizerInput }: AudioBus): VisualizerEngine {
  const canvas = document.createElement('canvas')
  canvas.width = INITIAL_SIZE
  canvas.height = INITIAL_SIZE
  // Butterchurn assumes WebGL 2 exists and fails obscurely when it does not.
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
  })
  if (!gl) throw new Error('MilkDrop needs WebGL 2, which is not available here. Try AVS mode.')

  const visualizer = butterchurn.createVisualizer(context, canvas, {
    width: INITIAL_SIZE,
    height: INITIAL_SIZE,
  })
  visualizer.connectAudio(visualizerInput)

  const presets = Object.entries(butterchurnPresets.getPresets()).sort(
    ([a], [b]) =>
      Number(b === OPENING_PRESET) - Number(a === OPENING_PRESET) || a.localeCompare(b),
  )
  let hasPreset = false

  return {
    canvas,
    presetNames: presets.map(([name]) => name),
    selectPreset(index) {
      const preset = presets[index]?.[1]
      if (!preset) return
      visualizer.loadPreset(preset, hasPreset ? BLEND_SECONDS : 0)
      hasPreset = true
    },
    resize(width, height) {
      const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)
      canvas.width = Math.max(1, Math.round(width * ratio))
      canvas.height = Math.max(1, Math.round(height * ratio))
      visualizer.setRendererSize(canvas.width, canvas.height)
    },
    render() {
      if (hasPreset) visualizer.render()
    },
    dispose() {
      visualizer.disconnectAudio(visualizerInput)
      // Browsers cap live WebGL contexts, so release this one immediately.
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      canvas.remove()
    },
  }
}
