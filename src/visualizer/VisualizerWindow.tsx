import { useEffect, useRef, useState } from 'react'
import { getAudioBus } from '../audio/audioBus'
import type { VisualizerSignal } from '../audio/useVisualizerSignal'
import { WindowFrame } from '../components/WindowFrame'
import { VISUALIZER_MODES, type VisualizerEngine, type VisualizerModeId } from './engine'

interface VisualizerWindowProps {
  signal: VisualizerSignal
  onClose: () => void
}

const PRESET_ERROR = 'This preset does not work on this computer. Pick another one.'
const MODE_IDS = Object.keys(VISUALIZER_MODES) as VisualizerModeId[]

/** Hosts one engine at a time and drives its render loop. */
export function VisualizerWindow({ signal, onClose }: VisualizerWindowProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const [modeId, setModeId] = useState<VisualizerModeId>('milkdrop')
  const [engine, setEngine] = useState<VisualizerEngine | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Remembered per mode, so switching back returns to the same preset.
  const [presets, setPresets] = useState<Readonly<Record<VisualizerModeId, number>>>({
    milkdrop: 0,
    avs: 0,
  })
  const presetIndex = presets[modeId]

  // Build the engine for this mode, and tear it down when the mode changes.
  useEffect(() => {
    let cancelled = false
    let created: VisualizerEngine | null = null
    setError(null)

    VISUALIZER_MODES[modeId].create(getAudioBus()).then(
      (next) => {
        if (cancelled) return next.dispose()
        created = next
        setEngine(next)
      },
      (reason: unknown) => {
        if (cancelled) return
        setError(reason instanceof Error ? reason.message : 'The visualizer could not start.')
      },
    )
    return () => {
      cancelled = true
      created?.dispose()
      setEngine(null)
    }
  }, [modeId])

  // Mount its canvas and keep the size in step.
  useEffect(() => {
    const stage = stageRef.current
    if (!engine || !stage) return
    stage.append(engine.canvas)

    const fit = (): void => engine.resize(stage.clientWidth, stage.clientHeight)
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(stage)
    return () => observer.disconnect()
  }, [engine])

  // Load the preset and render every frame. Presets are third-party shaders, so
  // a broken one must not take the player down with it.
  useEffect(() => {
    if (!engine) return
    setError(null)
    try {
      engine.selectPreset(presetIndex)
    } catch {
      setError(PRESET_ERROR)
      return
    }
    let frame = requestAnimationFrame(function loop(time) {
      try {
        engine.render(time)
      } catch {
        setError(PRESET_ERROR)
        return
      }
      frame = requestAnimationFrame(loop)
    })
    return () => cancelAnimationFrame(frame)
  }, [engine, presetIndex])

  const presetNames = engine?.presetNames ?? []
  const choosePreset = (index: number): void => setPresets({ ...presets, [modeId]: index })

  return (
    <WindowFrame
      title="PacAmp Visualizer"
      className="visualizer-window flex h-232 w-275 flex-col min-[1124px]:w-auto min-[1124px]:min-w-0 min-[1124px]:max-w-400 min-[1124px]:flex-1"
      onClose={onClose}
    >
      <div className="lcd relative mx-9 mt-6 min-h-0 flex-1 overflow-hidden">
        <div ref={stageRef} className="visualizer-stage absolute inset-0" />
        {error && (
          <p role="alert" className="playlist-note absolute inset-x-0 top-0">
            {error}
          </p>
        )}
      </div>

      <div className="flex h-30 shrink-0 items-center gap-4 px-9">
        <div role="group" aria-label="Visualizer mode" className="flex shrink-0 gap-1">
          {MODE_IDS.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === modeId}
              onClick={() => setModeId(id)}
              className="button toggle h-14 w-auto pr-5"
            >
              {VISUALIZER_MODES[id].label}
            </button>
          ))}
        </div>
        <select
          aria-label="Preset"
          value={presetIndex}
          disabled={!engine}
          onChange={(event) => choosePreset(Number(event.currentTarget.value))}
          className="lcd preset-select h-14 min-w-0 flex-1 px-3"
        >
          {presetNames.map((name, index) => (
            <option key={name} value={index}>
              {name}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!engine}
          onClick={() => choosePreset((presetIndex + 1) % Math.max(1, presetNames.length))}
          className="button h-14 shrink-0 px-5"
        >
          Next preset
        </button>
        {signal.toggleCapture && (
          <button
            type="button"
            aria-pressed={signal.mode === 'live'}
            onClick={signal.toggleCapture}
            title="Spotify does not give web pages its audio. Share this tab with audio so the visuals follow the real music instead of a simulated beat."
            className="button toggle h-14 w-auto shrink-0 pr-5"
          >
            Live audio
          </button>
        )}
      </div>
    </WindowFrame>
  )
}
