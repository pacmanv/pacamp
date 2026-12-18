/** Transport icons on an 11 × 9 grid, one unit per native skin pixel. */
const PATHS = {
  previous: 'M0 0h2v9H0zM10 0v9L3 4.5z',
  play: 'M1 0l9 4.5L1 9z',
  pause: 'M1 0h3v9H1zM7 0h3v9H7z',
  stop: 'M1 0h9v9H1z',
  next: 'M9 0h2v9H9zM1 0v9l7-4.5z',
  eject: 'M5.5 0L11 5H0zM0 7h11v2H0z',
  repeat: 'M2 1h7l2 2v2L9 7H5v2L2 6.2 5 3.6V5h3.4l.6-.6v-.8L8.4 3H2z',
} as const

export type IconName = keyof typeof PATHS

interface IconProps {
  name: IconName
  className?: string
}

export function Icon({ name, className = '' }: IconProps) {
  return (
    <svg viewBox="0 0 11 9" aria-hidden="true" className={`icon ${className}`}>
      <path d={PATHS[name]} />
    </svg>
  )
}
