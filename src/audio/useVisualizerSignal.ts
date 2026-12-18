import { useCallback, useEffect, useState } from 'react'
import type { PlaybackStatus, TrackSource } from '../player/playerTypes'
import { getAudioBus, resumeAudio } from './audioBus'
import { DEMO_LIST, findSong } from './demoSongs'
import { DemoSynth } from './demoSynth'
import { canCaptureTab, captureTabAudio, type TabCapture } from './tabCapture'

/**
 * What the visuals are reacting to:
 *   live       the actual sound (demo tunes, or Spotify through tab sharing)
 *   simulated  a silent stand-in beat, because Spotify's audio is out of reach
 */
export type SignalMode = 'live' | 'simulated'

export interface VisualizerSignal {
  readonly mode: SignalMode
  /** Starts or stops tab sharing. Null when it is not needed or supported. */
  readonly toggleCapture: (() => void) | null
}

const STAND_IN_TRACK = DEMO_LIST.tracks[0]?.id ?? ''

export function useVisualizerSignal(
  source: TrackSource,
  status: PlaybackStatus,
  onError: (message: string) => void,
): VisualizerSignal {
  const [capture, setCapture] = useState<TabCapture | null>(null)
  const needsStandIn = source === 'spotify' && capture === null

  // The stand-in is only connected to the visualizer input, never the speakers.
  useEffect(() => {
    if (!needsStandIn || status !== 'playing') return
    const { context, visualizerInput } = getAudioBus()
    const synth = new DemoSynth(context, [visualizerInput])
    synth.start(findSong(STAND_IN_TRACK), 0)
    resumeAudio().catch((error: Error) => onError(error.message))
    return () => synth.stop()
  }, [needsStandIn, status, onError])

  // Stop sharing when Spotify is no longer the source, and on unmount.
  useEffect(() => {
    if (!capture) return
    if (source !== 'spotify') setCapture(null)
    return () => capture.stop()
  }, [capture, source])

  const toggleCapture = useCallback(async () => {
    if (capture) {
      setCapture(null)
      return
    }
    try {
      await resumeAudio()
      const { context, visualizerInput } = getAudioBus()
      setCapture(await captureTabAudio(context, visualizerInput, () => setCapture(null)))
    } catch (error) {
      // Closing the browser's share dialog is a choice, not a failure.
      if (error instanceof DOMException && error.name === 'NotAllowedError') return
      onError(error instanceof Error ? error.message : 'Could not capture the tab audio.')
    }
  }, [capture, onError])

  return {
    mode: needsStandIn ? 'simulated' : 'live',
    toggleCapture: source === 'spotify' && canCaptureTab() ? () => void toggleCapture() : null,
  }
}
