import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import {
  getDesktopBridge,
  isWindowSize,
  measureLayout,
  parseCommand,
  type WindowSize,
} from './desktopBridge'

const SIZE_KEY = 'pacamp.size'
const DEFAULT_SIZE: WindowSize = 1

function readSize(): WindowSize {
  const saved = Number(localStorage.getItem(SIZE_KEY))
  return isWindowSize(saved) ? saved : DEFAULT_SIZE
}

export interface DesktopWindow {
  /** Put this on the element that contains every PacAmp window. */
  readonly rootRef: RefObject<HTMLDivElement | null>
  openMenu(): void
  minimize(): void
  quit(): void
}

/** Null in a browser. In the floating window, keeps its shape in step with the page. */
export function useDesktopWindow(onToggleSkin: () => void): DesktopWindow | null {
  const [bridge] = useState(getDesktopBridge)
  const [size, setSize] = useState(readSize)
  const rootRef = useRef<HTMLDivElement>(null)
  const lastLayout = useRef('')

  const sendLayout = useCallback((): void => {
    if (!bridge || !rootRef.current) return
    const layout = measureLayout(rootRef.current)
    const key = JSON.stringify(layout)
    if (key === lastLayout.current) return
    lastLayout.current = key
    bridge.postMessage(layout)
  }, [bridge])

  useLayoutEffect(() => {
    if (!bridge) return
    document.documentElement.dataset.host = 'desktop'
    document.documentElement.style.setProperty('--px', `${size}px`)
  }, [bridge, size])

  // Any render can open or close a window; unchanged layouts are not sent.
  useEffect(sendLayout)

  useEffect(() => {
    if (!bridge || !rootRef.current) return
    const observer = new ResizeObserver(sendLayout)
    observer.observe(rootRef.current)
    // Also fires when the window moves to a screen with another scale.
    window.addEventListener('resize', sendLayout)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', sendLayout)
    }
  }, [bridge, sendLayout])

  useEffect(() => {
    if (!bridge) return
    const onMessage = (event: MessageEvent<unknown>): void => {
      const command = parseCommand(event.data)
      if (command?.command === 'skin') onToggleSkin()
      if (command?.command === 'size') {
        localStorage.setItem(SIZE_KEY, String(command.value))
        setSize(command.value)
      }
    }
    const onContextMenu = (event: Event): void => {
      event.preventDefault()
      bridge.postMessage({ type: 'menu', size })
    }
    bridge.addEventListener('message', onMessage)
    window.addEventListener('contextmenu', onContextMenu)
    return () => {
      bridge.removeEventListener('message', onMessage)
      window.removeEventListener('contextmenu', onContextMenu)
    }
  }, [bridge, onToggleSkin, size])

  if (!bridge) return null
  return {
    rootRef,
    openMenu: () => bridge.postMessage({ type: 'menu', size }),
    minimize: () => bridge.postMessage({ type: 'minimize' }),
    quit: () => bridge.postMessage({ type: 'quit' }),
  }
}
