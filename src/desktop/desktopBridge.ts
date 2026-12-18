/**
 * Messages between PacAmp and the borderless window that can host it. The other
 * half is desktop/PacAmp.ps1. In an ordinary browser there is no bridge.
 */

/** Screen pixels per skin pixel. 1 is the size of the original Winamp. */
export const WINDOW_SIZES = [1, 1.5, 2] as const
export type WindowSize = (typeof WINDOW_SIZES)[number]

/** x, y, width and height in physical pixels. */
export type Rect = readonly [number, number, number, number]

export type HostMessage =
  /** The window takes exactly the shape of these rectangles. */
  | { type: 'layout'; width: number; height: number; rects: readonly Rect[] }
  | { type: 'menu'; size: WindowSize }
  | { type: 'minimize' }
  | { type: 'quit' }

/** What the user picked in the window's native menu. */
export type HostCommand = { command: 'size'; value: WindowSize } | { command: 'skin' }

export interface DesktopBridge {
  postMessage(message: HostMessage): void
  addEventListener(type: 'message', listener: (event: MessageEvent<unknown>) => void): void
  removeEventListener(type: 'message', listener: (event: MessageEvent<unknown>) => void): void
}

export const getDesktopBridge = (): DesktopBridge | null => window.chrome?.webview ?? null

export const isWindowSize = (value: unknown): value is WindowSize =>
  WINDOW_SIZES.some((size) => size === value)

export function parseCommand(data: unknown): HostCommand | null {
  if (typeof data !== 'object' || data === null || !('command' in data)) return null
  if (data.command === 'skin') return { command: 'skin' }
  if (data.command === 'size' && 'value' in data && isWindowSize(data.value)) {
    return { command: 'size', value: data.value }
  }
  return null
}

/** Measures every PacAmp window, so the host can cut away everything else. */
export function measureLayout(root: HTMLElement): Extract<HostMessage, { type: 'layout' }> {
  const scale = window.devicePixelRatio || 1
  const rects = [...root.querySelectorAll('.window, .top-strip')].map((element): Rect => {
    const { left, top, right, bottom } = element.getBoundingClientRect()
    const x = Math.round(left * scale)
    const y = Math.round(top * scale)
    return [x, y, Math.round(right * scale) - x, Math.round(bottom * scale) - y]
  })
  return {
    type: 'layout',
    width: Math.max(0, ...rects.map(([x, , width]) => x + width)),
    height: Math.max(0, ...rects.map(([, y, , height]) => y + height)),
    rects,
  }
}
