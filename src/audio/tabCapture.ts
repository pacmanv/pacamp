/**
 * Spotify's SDK plays protected audio and gives the page no access to it. The
 * one browser-approved way to see the real signal is for the user to share this
 * tab's audio, exactly as they would in a video call.
 */

/** Chromium-only hints that are missing from TypeScript's DOM types. */
interface TabCaptureOptions extends DisplayMediaStreamOptions {
  preferCurrentTab?: boolean
  selfBrowserSurface?: 'include' | 'exclude'
}

export interface TabCapture {
  stop(): void
}

export const canCaptureTab = (): boolean =>
  typeof navigator.mediaDevices?.getDisplayMedia === 'function'

/** Feeds this tab's sound into `destination` until stopped. */
export async function captureTabAudio(
  context: AudioContext,
  destination: AudioNode,
  onEnded: () => void,
): Promise<TabCapture> {
  const options: TabCaptureOptions = {
    // Browsers insist on a video track; it is dropped straight away below.
    video: true,
    // Voice-call processing would flatten the music.
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    preferCurrentTab: true,
    selfBrowserSurface: 'include',
  }
  const stream = await navigator.mediaDevices.getDisplayMedia(options)
  const [audioTrack] = stream.getAudioTracks()
  if (!audioTrack) {
    stream.getTracks().forEach((track) => track.stop())
    throw new Error('No audio was shared. Pick this tab and turn on "Also share tab audio".')
  }
  stream.getVideoTracks().forEach((track) => track.stop())

  const source = context.createMediaStreamSource(new MediaStream([audioTrack]))
  source.connect(destination)

  const stop = (): void => {
    source.disconnect()
    audioTrack.stop()
  }
  audioTrack.addEventListener('ended', () => {
    stop()
    onEnded()
  })
  return { stop }
}
