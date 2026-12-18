import type { ReactNode } from 'react'

interface WindowFrameProps {
  title: string
  className?: string
  onClose?: () => void
  /** Extra title bar buttons. */
  controls?: ReactNode
  children: ReactNode
}

/** The shared chrome: outer bevel, title bar and optional close button. */
export function WindowFrame({ title, className = '', onClose, controls, children }: WindowFrameProps) {
  return (
    <section aria-label={title} className={`window relative ${className}`}>
      <header className="title-bar relative flex h-14 shrink-0 items-center justify-center">
        <h2 className="title-text">{title}</h2>
        {controls}
        {onClose && (
          <button
            type="button"
            aria-label={`Close ${title}`}
            onClick={onClose}
            className="close-button absolute right-2 top-3 size-9"
          >
            <svg viewBox="0 0 9 9" aria-hidden="true" className="size-full">
              <path d="M2 2l5 5M7 2L2 7" />
            </svg>
          </button>
        )}
      </header>
      {children}
    </section>
  )
}
