import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { getAudioBus } from '../audio/audioBus'
import { RangeSlider } from '../components/RangeSlider'
import { VISUALIZER_MODES, type VisualizerEngine } from '../visualizer/engine'
import { VisualizerWindow } from '../visualizer/VisualizerWindow'
import { stubWebAudio } from './fakes'

/** Stands in for a real renderer, with three presets. */
const fakeEngine = (): VisualizerEngine => ({
  canvas: document.createElement('canvas'),
  presetNames: ['One', 'Two', 'Three'],
  selectPreset: vi.fn(),
  resize: vi.fn(),
  render: vi.fn(),
  dispose: vi.fn(),
})

beforeEach(() => {
  stubWebAudio()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn()
      disconnect = vi.fn()
    },
  )
})

afterEach(() => vi.unstubAllGlobals())

test('cycles presets, and remembers the choice for each mode', async () => {
  // Arrange
  const milkdrop = fakeEngine()
  const avs = fakeEngine()
  vi.spyOn(VISUALIZER_MODES.milkdrop, 'create').mockResolvedValue(milkdrop)
  vi.spyOn(VISUALIZER_MODES.avs, 'create').mockResolvedValue(avs)
  const user = userEvent.setup()
  render(<VisualizerWindow signal={{ mode: 'live', toggleCapture: null }} onClose={vi.fn()} />)
  await screen.findByRole('option', { name: 'Three' })
  const picker = screen.getByRole('combobox', { name: 'Preset' })

  // Act and assert: the button wraps around, the dropdown jumps
  await user.selectOptions(picker, 'Three')
  expect(milkdrop.selectPreset).toHaveBeenLastCalledWith(2)
  await user.click(screen.getByRole('button', { name: 'Next preset' }))
  expect(milkdrop.selectPreset).toHaveBeenLastCalledWith(0)
  await user.selectOptions(picker, 'Two')

  await user.click(screen.getByRole('button', { name: 'AVS' }))
  await vi.waitFor(() => expect(avs.selectPreset).toHaveBeenLastCalledWith(0))
  expect(milkdrop.dispose).toHaveBeenCalledOnce()

  await user.click(screen.getByRole('button', { name: 'MilkDrop' }))
  await vi.waitFor(() => expect(milkdrop.selectPreset).toHaveBeenLastCalledWith(1))
})

test('offers tab sharing only when the signal supports it', async () => {
  vi.spyOn(VISUALIZER_MODES.milkdrop, 'create').mockResolvedValue(fakeEngine())
  const toggleCapture = vi.fn()
  const user = userEvent.setup()
  render(<VisualizerWindow signal={{ mode: 'simulated', toggleCapture }} onClose={vi.fn()} />)

  await user.click(await screen.findByRole('button', { name: 'Live audio' }))
  expect(toggleCapture).toHaveBeenCalledOnce()
})

test('the AVS engine sizes its canvas and draws the selected preset', async () => {
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (target, key: string) => (target[key] ??= vi.fn()),
  }) as unknown as CanvasRenderingContext2D
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx)
  const engine = await VISUALIZER_MODES.avs.create(getAudioBus())

  engine.resize(320.4, 0)
  expect([engine.canvas.width, engine.canvas.height]).toEqual([320, 1])

  engine.selectPreset(1)
  engine.render(1000)
  expect(ctx.fillRect).toHaveBeenCalled()
  engine.dispose()
})

test('a slider follows the drag and commits once on release', () => {
  // Arrange
  const onChange = vi.fn()
  const onCommit = vi.fn()
  render(
    <RangeSlider
      label="Seek"
      value={10}
      max={100}
      describe={(value) => `${value} s`}
      className=""
      onChange={onChange}
      onCommit={onCommit}
    />,
  )
  const slider = screen.getByRole('slider', { name: 'Seek' })

  // Act
  fireEvent.change(slider, { target: { value: '40' } })
  fireEvent.change(slider, { target: { value: '60' } })

  // Assert
  expect(slider).toHaveAttribute('aria-valuetext', '60 s')
  expect(onCommit).not.toHaveBeenCalled()
  fireEvent.pointerUp(slider)
  fireEvent.blur(slider)
  expect(onChange.mock.calls).toEqual([[40], [60]])
  expect(onCommit.mock.calls).toEqual([[60]])
})

test('a preset that fails shows a message, and another preset recovers', async () => {
  const engine = fakeEngine()
  vi.mocked(engine.selectPreset).mockImplementation((index) => {
    if (index === 1) throw new Error('shader failed')
  })
  vi.spyOn(VISUALIZER_MODES.milkdrop, 'create').mockResolvedValue(engine)
  const user = userEvent.setup()
  render(<VisualizerWindow signal={{ mode: 'live', toggleCapture: null }} onClose={vi.fn()} />)
  await screen.findByRole('option', { name: 'Two' })

  await user.click(screen.getByRole('button', { name: 'Next preset' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Pick another')
  await user.click(screen.getByRole('button', { name: 'Next preset' }))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('a cancelled touch drag returns the slider to the real position', () => {
  const onCommit = vi.fn()
  render(
    <RangeSlider label="Seek" value={10} max={100} describe={String} className="" onCommit={onCommit} />,
  )
  const slider = screen.getByRole('slider', { name: 'Seek' })
  fireEvent.change(slider, { target: { value: '60' } })
  fireEvent.pointerCancel(slider)
  expect(slider).toHaveValue('10')
  expect(onCommit).not.toHaveBeenCalled()
})
