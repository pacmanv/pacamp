/**
 * One shared Web Audio graph:
 *
 *   demo synth ──┬─> output ──> speakers
 *                └─> visualizerInput ──> analyser (mini spectrum, AVS modes)
 *   tab capture ───> visualizerInput ──> Butterchurn (MilkDrop)
 *
 * visualizerInput is never routed to the speakers, so anything connected to it
 * drives the visuals silently.
 */
export interface AudioBus {
  readonly context: AudioContext
  readonly output: GainNode
  readonly visualizerInput: GainNode
  readonly analyser: AnalyserNode
}

const ANALYSER_FFT_SIZE = 1024
const ANALYSER_SMOOTHING = 0.75

let bus: AudioBus | null = null

export function getAudioBus(): AudioBus {
  if (bus) return bus

  const context = new AudioContext()
  const output = context.createGain()
  output.connect(context.destination)

  const visualizerInput = context.createGain()
  const analyser = context.createAnalyser()
  analyser.fftSize = ANALYSER_FFT_SIZE
  analyser.smoothingTimeConstant = ANALYSER_SMOOTHING
  visualizerInput.connect(analyser)

  bus = { context, output, visualizerInput, analyser }
  return bus
}

/**
 * Browsers start an AudioContext suspended until the user interacts with the
 * page. Call this from playback actions, which always follow a click or key.
 */
export async function resumeAudio(): Promise<void> {
  const { context } = getAudioBus()
  if (context.state === 'suspended') await context.resume()
}
