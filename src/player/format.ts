import type { Track } from './playerTypes'

const MS_PER_SECOND = 1000
const SECONDS_PER_MINUTE = 60
const MINUTES_PER_HOUR = 60

function split(ms: number): { minutes: number; seconds: number } {
  const total = Number.isFinite(ms) ? Math.max(0, Math.floor(ms / MS_PER_SECOND)) : 0
  return { minutes: Math.floor(total / SECONDS_PER_MINUTE), seconds: total % SECONDS_PER_MINUTE }
}

const pad = (value: number): string => String(value).padStart(2, '0')

/** "3:07", or "1:02:07" from an hour up. Used in lists. */
export function formatDuration(ms: number): string {
  const { minutes, seconds } = split(ms)
  if (minutes < MINUTES_PER_HOUR) return `${minutes}:${pad(seconds)}`
  const hours = Math.floor(minutes / MINUTES_PER_HOUR)
  return `${hours}:${pad(minutes % MINUTES_PER_HOUR)}:${pad(seconds)}`
}

/** "03:07". The LED clock only has four digits, so minutes stop at 99. */
export function formatClock(ms: number): string {
  const { minutes, seconds } = split(ms)
  return `${pad(Math.min(minutes, 99))}:${pad(seconds)}`
}

export function trackLabel(track: Track): string {
  return track.artist ? `${track.artist} - ${track.title}` : track.title
}
