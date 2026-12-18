import type { AudioBus } from '../audio/audioBus'

/**
 * A renderer the visualizer window can host. To add another mode, implement
 * this interface and register it in VISUALIZER_MODES.
 */
export interface VisualizerEngine {
  /** Each engine owns its canvas, since 2D and WebGL contexts cannot share one. */
  readonly canvas: HTMLCanvasElement
  readonly presetNames: readonly string[]
  selectPreset(index: number): void
  /** Size in CSS pixels; engines choose their own resolution. */
  resize(width: number, height: number): void
  render(timeMs: number): void
  dispose(): void
}

export interface VisualizerMode {
  readonly label: string
  readonly create: (bus: AudioBus) => Promise<VisualizerEngine>
}

export type VisualizerModeId = 'milkdrop' | 'avs'

// Loaded on demand, so Butterchurn never delays the player itself.
export const VISUALIZER_MODES: Readonly<Record<VisualizerModeId, VisualizerMode>> = {
  milkdrop: {
    label: 'MilkDrop',
    create: async (bus) => (await import('./milkdropEngine')).createMilkdropEngine(bus),
  },
  avs: {
    label: 'AVS',
    create: async (bus) => (await import('./avsEngine')).createAvsEngine(bus),
  },
}
