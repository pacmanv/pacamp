import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { measureLayout, parseCommand, type HostMessage } from '../desktop/desktopBridge'
import { stubWebAudio } from './fakes'

/** Stands in for the WebView2 side of the bridge. */
class FakeBridge extends EventTarget {
  readonly sent: HostMessage[] = []
  postMessage(message: HostMessage): void {
    this.sent.push(message)
  }
  receive(data: unknown): void {
    act(() => void this.dispatchEvent(new MessageEvent('message', { data })))
  }
}

let bridge: FakeBridge

beforeEach(() => {
  stubWebAudio()
  bridge = new FakeBridge()
  vi.stubGlobal('chrome', { webview: bridge })
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn()
      disconnect = vi.fn()
    },
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

afterEach(() => {
  vi.unstubAllGlobals()
  delete document.documentElement.dataset.host
  document.documentElement.removeAttribute('style')
})

test('starts at the original Winamp size, with its own window buttons', async () => {
  const user = userEvent.setup()
  render(<App />)
  expect(document.documentElement.dataset.host).toBe('desktop')
  expect(document.documentElement.style.getPropertyValue('--px')).toBe('1px')
  expect(screen.queryByRole('switch', { name: 'Amber skin' })).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'PacAmp menu' }))
  await user.click(screen.getByRole('button', { name: 'Minimize' }))
  await user.click(screen.getByRole('button', { name: 'Close PacAmp' }))
  expect(bridge.sent.filter(({ type }) => type !== 'layout')).toEqual([
    { type: 'menu', size: 1 },
    { type: 'minimize' },
    { type: 'quit' },
  ])
})

test('follows the size and skin chosen in the menu, and remembers them', async () => {
  const { container, unmount } = render(<App />)
  bridge.receive({ command: 'size', value: 2 })
  bridge.receive({ command: 'skin' })
  await waitFor(() => expect(container.firstChild).toHaveAttribute('data-skin', 'amber'))
  unmount()

  expect(render(<App />).container.firstChild).toHaveAttribute('data-skin', 'amber')
  expect(document.documentElement.style.getPropertyValue('--px')).toBe('2px')
})

test('a right-click opens the native menu instead of the browser one', () => {
  render(<App />)
  const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
  document.body.dispatchEvent(event)
  expect(event.defaultPrevented).toBe(true)
  expect(bridge.sent.at(-1)).toEqual({ type: 'menu', size: 1 })
})

test('ignores commands it does not know', () => {
  expect(parseCommand({ command: 'size', value: 50 })).toBeNull()
  expect(parseCommand({ command: 'format-disk' })).toBeNull()
  expect(parseCommand('skin')).toBeNull()
  expect(parseCommand(null)).toBeNull()
})

test('reports each window in physical pixels', () => {
  vi.stubGlobal('devicePixelRatio', 1.25)
  const root = document.createElement('div')
  root.innerHTML = '<i class="window"></i><i class="window"></i><i></i>'
  const boxes = [new DOMRect(0, 0, 275, 116), new DOMRect(275, 0, 275, 232)]
  root.querySelectorAll('.window').forEach((element, i) => {
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(boxes[i] ?? new DOMRect())
  })
  expect(measureLayout(root)).toEqual({
    type: 'layout',
    width: 688,
    height: 290,
    rects: [
      [0, 0, 344, 145],
      [344, 0, 344, 290],
    ],
  })
})
