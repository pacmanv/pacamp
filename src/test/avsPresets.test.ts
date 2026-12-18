import { afterEach, expect, test, vi } from 'vitest'
import { canCaptureTab, captureTabAudio } from '../audio/tabCapture'
import { AVS_PRESETS, type AvsFrame } from '../visualizer/avsPresets'

/** Records calls and swallows property writes, like a canvas nobody sees. */
function fakeContext(): CanvasRenderingContext2D {
  return new Proxy({} as Record<string, unknown>, {
    get: (target, key: string) => (target[key] ??= vi.fn()),
  }) as unknown as CanvasRenderingContext2D
}

const frame = (ctx: CanvasRenderingContext2D): AvsFrame => ({
  ctx,
  width: 320,
  height: 200,
  seconds: 12.5,
  wave: Array.from({ length: 64 }, (_, i) => Math.sin(i)),
  spectrum: Array.from({ length: 16 }, (_, i) => i / 16),
  bass: 0.5,
  treble: 0.5,
})

test.each(AVS_PRESETS.map((preset) => [preset.name, preset] as const))(
  '%s draws only finite coordinates',
  (_name, preset) => {
    const ctx = fakeContext()
    preset.draw(frame(ctx))
    const drawn = [ctx.lineTo, ctx.fillRect].flatMap((method) => vi.mocked(method).mock.calls)
    expect(drawn.length).toBeGreaterThan(0)
    expect(drawn.flat().every(Number.isFinite)).toBe(true)
  },
)

// ------------------------------------------------------------- tab capture

const mediaTrack = () => Object.assign(new EventTarget(), { stop: vi.fn() })

function stubCapture(audio: ReturnType<typeof mediaTrack>[]) {
  const video = mediaTrack()
  const stream = {
    getAudioTracks: () => audio,
    getVideoTracks: () => [video],
    getTracks: () => [...audio, video],
  }
  vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia: vi.fn(async () => stream) } })
  vi.stubGlobal('MediaStream', class {})
  const source = { connect: vi.fn(), disconnect: vi.fn() }
  const context = { createMediaStreamSource: () => source } as unknown as AudioContext
  return { video, source, context }
}

afterEach(() => vi.unstubAllGlobals())

test('feeds shared tab audio to the visualizer and drops the video', async () => {
  const audio = mediaTrack()
  const { video, source, context } = stubCapture([audio])
  const destination = {} as AudioNode
  const onEnded = vi.fn()

  expect(canCaptureTab()).toBe(true)
  await captureTabAudio(context, destination, onEnded)
  expect(source.connect).toHaveBeenCalledWith(destination)
  expect(video.stop).toHaveBeenCalled()
  expect(audio.stop).not.toHaveBeenCalled()

  audio.dispatchEvent(new Event('ended'))
  expect(onEnded).toHaveBeenCalled()
  expect(source.disconnect).toHaveBeenCalled()
})

test('explains when the tab was shared without its audio', async () => {
  const { video, context } = stubCapture([])
  await expect(captureTabAudio(context, {} as AudioNode, vi.fn())).rejects.toThrow('tab audio')
  expect(video.stop).toHaveBeenCalled()
})
