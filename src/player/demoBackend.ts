import { getAudioBus, resumeAudio } from '../audio/audioBus'
import { findSong } from '../audio/demoSongs'
import { DemoSynth } from '../audio/demoSynth'
import { currentPosition, type PlayerBackend, type Track, type TrackList } from './playerTypes'
import { createSnapshotStore } from './snapshotStore'

/** Pressing Previous later than this restarts the track, as Winamp does. */
const RESTART_THRESHOLD_MS = 3000

/** The sound-making half, separated so the transport logic is testable. */
export interface DemoOutput {
  start(track: Track, positionMs: number): Promise<void>
  stop(): void
  setVolume(volume: number): void
}

export function createSynthOutput(): DemoOutput {
  // Created on first play: browsers want audio to start from a user gesture.
  let synth: DemoSynth | null = null
  let volume = 1
  let latestRequest = 0
  return {
    async start(track, positionMs) {
      latestRequest += 1
      const request = latestRequest
      await resumeAudio()
      // Stopped, or asked for another track, while the audio was waking up.
      if (request !== latestRequest) return
      const { context, output, visualizerInput } = getAudioBus()
      output.gain.value = volume
      synth ??= new DemoSynth(context, [output, visualizerInput])
      synth.start(findSong(track.id), positionMs / 1000)
    },
    stop() {
      latestRequest += 1
      synth?.stop()
    },
    setVolume(next) {
      volume = next
      if (synth) getAudioBus().output.gain.value = next
    },
  }
}

export function createDemoBackend(output: DemoOutput = createSynthOutput()): PlayerBackend {
  const store = createSnapshotStore()
  let tracks: readonly Track[] = []
  let index = 0
  let endTimer: ReturnType<typeof setTimeout> | undefined
  /** Goes up whenever playback starts or halts, so outdated starts can tell. */
  let generation = 0

  const halt = (): void => {
    generation += 1
    clearTimeout(endTimer)
    output.stop()
  }

  const startAt = async (trackIndex: number, positionMs: number): Promise<void> => {
    const track = tracks[trackIndex]
    if (!track) return
    halt()
    index = trackIndex
    const mine = generation
    const showPlaying = (): void =>
      store.update({ status: 'playing', track, positionMs, capturedAt: Date.now() })

    // Shown before the sound starts, so Pause and Stop work straight away.
    showPlaying()
    try {
      await output.start(track, positionMs)
    } catch (error) {
      if (mine === generation) freeze('stopped', 0)
      throw error
    }
    if (mine !== generation) return
    showPlaying()
    endTimer = setTimeout(() => {
      // No caller is left to report to, and startAt already shows "stopped".
      onTrackEnd().catch(() => undefined)
    }, track.durationMs - positionMs)
  }

  const freeze = (status: 'paused' | 'stopped', positionMs: number): void => {
    halt()
    store.update({ status, positionMs, capturedAt: Date.now() })
  }

  const randomOtherIndex = (): number => {
    if (tracks.length < 2) return index
    const jump = 1 + Math.floor(Math.random() * (tracks.length - 1))
    return (index + jump) % tracks.length
  }

  const onTrackEnd = async (): Promise<void> => {
    const { shuffle, repeat } = store.get()
    if (shuffle) return startAt(randomOtherIndex(), 0)
    if (index + 1 < tracks.length) return startAt(index + 1, 0)
    if (repeat) return startAt(0, 0)
    freeze('stopped', 0)
  }

  const positionNow = (): number => currentPosition(store.get(), Date.now())

  return {
    subscribe: store.subscribe,
    getSnapshot: store.get,
    async playFrom(list: TrackList, trackIndex: number) {
      tracks = list.tracks
      await startAt(trackIndex, 0)
    },
    async resume() {
      if (store.get().status !== 'playing') await startAt(index, store.get().positionMs)
    },
    async pause() {
      if (store.get().status === 'playing') freeze('paused', positionNow())
    },
    async stop() {
      freeze('stopped', 0)
    },
    async next() {
      if (tracks.length === 0) return
      await startAt(store.get().shuffle ? randomOtherIndex() : (index + 1) % tracks.length, 0)
    },
    async previous() {
      if (tracks.length === 0) return
      const restart = positionNow() > RESTART_THRESHOLD_MS
      await startAt(restart ? index : (index - 1 + tracks.length) % tracks.length, 0)
    },
    async seek(positionMs) {
      if (store.get().status === 'playing') await startAt(index, positionMs)
      else store.update({ positionMs, capturedAt: Date.now() })
    },
    async setVolume(volume) {
      output.setVolume(volume)
    },
    async setShuffle(shuffle) {
      store.update({ shuffle })
    },
    async setRepeat(repeat) {
      store.update({ repeat })
    },
    dispose: halt,
  }
}
