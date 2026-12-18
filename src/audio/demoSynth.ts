import { notesAtStep, stepSeconds, type Note, type Song } from './demoSongs'

const SCHEDULER_INTERVAL_MS = 100
/** Longer than the 1 s timer throttling applied to background tabs. */
const LOOKAHEAD_SECONDS = 1.5
const FADE_SECONDS = 0.02
const MIX_LEVEL = 0.5

const midiToHz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12)

/** Plays a Song into the given audio nodes, starting anywhere in the song. */
export class DemoSynth {
  private readonly noise: AudioBuffer
  private timer: ReturnType<typeof setInterval> | null = null
  private mix: GainNode | null = null

  constructor(
    private readonly context: AudioContext,
    private readonly outputs: readonly AudioNode[],
  ) {
    this.noise = createNoise(context)
  }

  start(song: Song, offsetSeconds: number): void {
    this.stop()
    const mix = this.context.createGain()
    mix.gain.value = MIX_LEVEL
    this.outputs.forEach((output) => mix.connect(output))
    this.mix = mix

    const secondsPerStep = stepSeconds(song)
    const startedAt = this.context.currentTime - offsetSeconds
    let step = Math.ceil(offsetSeconds / secondsPerStep)

    const schedule = (): void => {
      const horizon = this.context.currentTime + LOOKAHEAD_SECONDS
      for (; startedAt + step * secondsPerStep < horizon; step += 1) {
        const time = Math.max(startedAt + step * secondsPerStep, this.context.currentTime)
        notesAtStep(song, step).forEach((note) => this.playNote(note, song, time, mix))
      }
    }
    schedule()
    this.timer = setInterval(schedule, SCHEDULER_INTERVAL_MS)
  }

  /** Also silences notes that were already scheduled, by dropping their mix. */
  stop(): void {
    if (this.timer !== null) clearInterval(this.timer)
    this.timer = null
    const { mix } = this
    if (!mix) return
    this.mix = null
    mix.gain.setTargetAtTime(0, this.context.currentTime, FADE_SECONDS / 4)
    setTimeout(() => mix.disconnect(), FADE_SECONDS * 1000 * 2)
  }

  private playNote(note: Note, song: Song, time: number, mix: GainNode): void {
    switch (note.kind) {
      case 'kick':
        return this.kick(time, mix)
      case 'snare':
        return this.hiss(time, mix, { level: 0.35, seconds: 0.16, highpass: 1500 })
      case 'hat':
        return this.hiss(time, mix, { level: 0.12, seconds: 0.05, highpass: 7000 })
      case 'bass':
        return this.tone(time, mix, {
          hz: midiToHz(note.midi),
          type: 'sawtooth',
          level: 0.4,
          seconds: 0.22,
          lowpass: 500,
        })
      case 'lead':
        return this.tone(time, mix, {
          hz: midiToHz(note.midi),
          type: song.lead,
          level: 0.13,
          seconds: 0.18,
          lowpass: 3500,
        })
    }
  }

  private envelope(time: number, level: number, seconds: number): GainNode {
    const gain = this.context.createGain()
    gain.gain.setValueAtTime(level, time)
    gain.gain.exponentialRampToValueAtTime(0.001, time + seconds)
    return gain
  }

  private kick(time: number, mix: GainNode): void {
    const seconds = 0.28
    const oscillator = this.context.createOscillator()
    oscillator.frequency.setValueAtTime(150, time)
    oscillator.frequency.exponentialRampToValueAtTime(45, time + 0.1)
    oscillator.connect(this.envelope(time, 0.9, seconds)).connect(mix)
    oscillator.start(time)
    oscillator.stop(time + seconds)
  }

  private hiss(
    time: number,
    mix: GainNode,
    options: { level: number; seconds: number; highpass: number },
  ): void {
    const source = this.context.createBufferSource()
    source.buffer = this.noise
    const filter = this.context.createBiquadFilter()
    filter.type = 'highpass'
    filter.frequency.value = options.highpass
    source
      .connect(filter)
      .connect(this.envelope(time, options.level, options.seconds))
      .connect(mix)
    source.start(time)
    source.stop(time + options.seconds)
  }

  private tone(
    time: number,
    mix: GainNode,
    options: { hz: number; type: OscillatorType; level: number; seconds: number; lowpass: number },
  ): void {
    const oscillator = this.context.createOscillator()
    oscillator.type = options.type
    oscillator.frequency.value = options.hz
    const filter = this.context.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = options.lowpass
    oscillator
      .connect(filter)
      .connect(this.envelope(time, options.level, options.seconds))
      .connect(mix)
    oscillator.start(time)
    oscillator.stop(time + options.seconds)
  }
}

function createNoise(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, Math.floor(context.sampleRate / 4), context.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1
  return buffer
}
