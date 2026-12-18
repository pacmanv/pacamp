import type { DesktopWindow } from '../desktop/useDesktopWindow'

const SHAPES = {
  menu: 'M2 3h5M2 6h5',
  minimize: 'M2 7h5',
  quit: 'M2 2l5 5M7 2L2 7',
} as const

interface WindowButtonProps {
  shape: keyof typeof SHAPES
  label: string
  position: string
  onClick: () => void
}

function WindowButton({ shape, label, position, onClick }: WindowButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`close-button window-button absolute top-3 size-9 ${position}`}
    >
      <svg viewBox="0 0 9 9" aria-hidden="true" className="size-full">
        <path d={SHAPES[shape]} />
      </svg>
    </button>
  )
}

/** Menu, minimize and close, for the floating window that has no Windows title bar. */
export function WindowButtons({ desktop }: { desktop: DesktopWindow }) {
  return (
    <>
      <WindowButton shape="menu" label="PacAmp menu" position="left-3" onClick={desktop.openMenu} />
      <WindowButton shape="minimize" label="Minimize" position="right-12" onClick={desktop.minimize} />
      <WindowButton shape="quit" label="Close PacAmp" position="right-2" onClick={desktop.quit} />
    </>
  )
}
