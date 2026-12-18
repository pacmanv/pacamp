import { expect, test } from 'vitest'
import { formatClock, formatDuration, trackLabel } from '../player/format'
import { currentPosition, IDLE_SNAPSHOT, isSameTrack, type Track } from '../player/playerTypes'

const track: Track = { id: 'a', uri: 'uri:a', title: 'Song', artist: 'Band', durationMs: 10_000 }

test('formats durations for lists', () => {
  expect(formatDuration(0)).toBe('0:00')
  expect(formatDuration(187_900)).toBe('3:07')
  expect(formatDuration(3_727_000)).toBe('1:02:07')
  expect(formatDuration(Number.NaN)).toBe('0:00')
})

test('formats the four-digit clock and caps it at 99 minutes', () => {
  expect(formatClock(65_000)).toBe('01:05')
  expect(formatClock(7_200_000)).toBe('99:00')
})

test('labels tracks, with or without an artist', () => {
  expect(trackLabel(track)).toBe('Band - Song')
  expect(trackLabel({ ...track, artist: '' })).toBe('Song')
})

test('extrapolates the position while playing, up to the end of the track', () => {
  const playing = { ...IDLE_SNAPSHOT, status: 'playing', track, positionMs: 1000, capturedAt: 500 } as const
  expect(currentPosition(playing, 2500)).toBe(3000)
  expect(currentPosition(playing, 400)).toBe(1000)
  expect(currentPosition(playing, 99_999)).toBe(10_000)
  expect(currentPosition({ ...playing, status: 'paused' }, 2500)).toBe(1000)
})

test('recognizes a track that Spotify swapped for a regional version', () => {
  expect(isSameTrack(track, track)).toBe(true)
  expect(isSameTrack(track, { ...track, uri: 'uri:b', linkedUri: 'uri:a' })).toBe(true)
  expect(isSameTrack(track, { ...track, uri: 'uri:b' })).toBe(false)
  expect(isSameTrack(track, null)).toBe(false)
})
