// Butterchurn 2.x ships without types. Only the parts PacAmp uses are declared.

declare module 'butterchurn' {
  export type ButterchurnPreset = Record<string, unknown>

  export interface ButterchurnVisualizer {
    connectAudio(node: AudioNode): void
    disconnectAudio(node: AudioNode): void
    loadPreset(preset: ButterchurnPreset, blendSeconds: number): void
    setRendererSize(width: number, height: number): void
    render(): void
  }

  interface Butterchurn {
    createVisualizer(
      context: AudioContext,
      canvas: HTMLCanvasElement,
      options: { width: number; height: number; pixelRatio?: number; textureRatio?: number },
    ): ButterchurnVisualizer
  }

  const butterchurn: Butterchurn
  export default butterchurn
}

declare module 'butterchurn-presets' {
  import type { ButterchurnPreset } from 'butterchurn'

  const presets: { getPresets(): Record<string, ButterchurnPreset> }
  export default presets
}
