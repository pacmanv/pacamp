import { useEffect, useState } from 'react'
import { currentPosition, type PlaybackSnapshot } from './playerTypes'

const TICK_MS = 200

/** The playhead in milliseconds, ticking while music plays. */
export function usePlaybackPosition(snapshot: PlaybackSnapshot): number {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (snapshot.status !== 'playing') return
    const timer = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(timer)
  }, [snapshot.status])

  return currentPosition(snapshot, now)
}
