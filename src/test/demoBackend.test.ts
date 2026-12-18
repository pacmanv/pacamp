import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { DEMO_LIST, findSong, notesAtStep, STEPS_PER_BAR } from '../audio/demoSongs'
import { createDemoBackend, type DemoOutput } from '../player/demoBackend'
import type { PlayerBackend } from '../player/playerTypes'

let output: DemoOutput
let backend: PlayerBackend

const title = () => backend.getSnapshot().track?.title
const status = () => backend.getSnapshot().status

beforeEach(() => {
  vi.useFakeTimers()
  output = { start: vi.fn(async () => {}), stop: vi.fn(), setVolume: vi.fn() }
  backend = createDemoBackend(output)
})

afterEach(() => {
  backend.dispose()
  vi.useRealTimers()
})

test('pauses at the current position and resumes from there', async () => {
  await backend.playFrom(DEMO_LIST, 0)
  vi.advanceTimersByTime(5000)
  await backend.pause()
  expect(backend.getSnapshot()).toMatchObject({ status: 'paused', positionMs: 5000 })

  await backend.resume()
  expect(output.start).toHaveBeenLastCalledWith(DEMO_LIST.tracks[0], 5000)
  expect(status()).toBe('playing')
})

test('stop returns to the beginning', async () => {
  await backend.playFrom(DEMO_LIST, 1)
  vi.advanceTimersByTime(5000)
  await backend.stop()
  expect(backend.getSnapshot()).toMatchObject({ status: 'stopped', positionMs: 0 })
  expect(output.stop).toHaveBeenCalled()
})

test('previous restarts the track first, then goes back one', async () => {
  await backend.playFrom(DEMO_LIST, 1)
  vi.advanceTimersByTime(4000)
  await backend.previous()
  expect(title()).toBe('Dial-Up Sunrise')
  await backend.previous()
  expect(title()).toBe('Llama Drive')
})

test('next wraps around, and shuffle never repeats the same track', async () => {
  await backend.playFrom(DEMO_LIST, 2)
  await backend.next()
  expect(title()).toBe('Llama Drive')

  await backend.setShuffle(true)
  for (let i = 0; i < 20; i += 1) {
    const before = title()
    await backend.next()
    expect(title()).not.toBe(before)
  }
})

test('advances by itself, then stops after the last track unless repeating', async () => {
  await backend.playFrom(DEMO_LIST, 1)
  await vi.advanceTimersByTimeAsync(80_000)
  expect(title()).toBe('Skin Deep')
  await vi.advanceTimersByTimeAsync(75_000)
  expect(status()).toBe('stopped')

  await backend.setRepeat(true)
  await backend.playFrom(DEMO_LIST, 2)
  await vi.advanceTimersByTimeAsync(75_000)
  expect(title()).toBe('Llama Drive')
  expect(status()).toBe('playing')
})

test('seeking while playing moves the sound and the end of the track', async () => {
  await backend.playFrom(DEMO_LIST, 0)
  await backend.seek(85_000)
  expect(output.start).toHaveBeenLastCalledWith(DEMO_LIST.tracks[0], 85_000)
  await vi.advanceTimersByTimeAsync(5000)
  expect(title()).toBe('Dial-Up Sunrise')
})

test('seeking while paused only moves the playhead', async () => {
  await backend.playFrom(DEMO_LIST, 0)
  await backend.pause()
  await backend.seek(30_000)
  expect(output.start).toHaveBeenCalledTimes(1)
  expect(backend.getSnapshot()).toMatchObject({ status: 'paused', positionMs: 30_000 })
})

test('next and previous do nothing before a list is loaded', async () => {
  await backend.next()
  await backend.previous()
  expect(output.start).not.toHaveBeenCalled()
})

test('demo songs hold the drums back for a two-bar intro', () => {
  const song = findSong('demo:llama-drive')
  const kinds = (step: number) => notesAtStep(song, step).map((note) => note.kind)
  expect(kinds(0)).not.toContain('kick')
  expect(kinds(2 * STEPS_PER_BAR)).toEqual(expect.arrayContaining(['kick', 'hat', 'lead']))
  expect(() => findSong('demo:missing')).toThrow('Unknown demo track')
})

test('pausing while the sound is still starting wins over the start', async () => {
  let begin: () => void = () => {}
  vi.mocked(output.start).mockReturnValueOnce(new Promise((resolve) => (begin = resolve)))
  const starting = backend.playFrom(DEMO_LIST, 0)
  await backend.pause()
  begin()
  await starting
  await vi.advanceTimersByTimeAsync(100_000)
  expect(status()).toBe('paused')
  expect(title()).toBe('Llama Drive')
})

test('shows the player as stopped when the sound cannot start', async () => {
  vi.mocked(output.start).mockRejectedValueOnce(new Error('no audio device'))
  await expect(backend.playFrom(DEMO_LIST, 0)).rejects.toThrow('no audio device')
  expect(status()).toBe('stopped')
})
