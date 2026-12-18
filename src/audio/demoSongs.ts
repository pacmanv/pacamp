import type { Track, TrackList } from '../player/playerTypes'

/**
 * Short generated tunes, so the player and visualizers work before Spotify is
 * set up. A song is just data; demoSynth.ts turns it into sound.
 */
export interface Song {
  readonly bpm: number
  /** One chord per bar, as MIDI notes with the root first. */
  readonly chords: readonly (readonly number[])[]
  readonly lead: OscillatorType
  readonly kick: readonly number[]
  readonly snare: readonly number[]
  readonly bass: readonly number[]
}

export type NoteKind = 'kick' | 'snare' | 'hat' | 'bass' | 'lead'

export interface Note {
  readonly kind: NoteKind
  readonly midi: number
}

export const STEPS_PER_BAR = 16
const STEPS_PER_BEAT = 4
const OCTAVE = 12
/** The first two bars have no drums, so each song builds up. */
const INTRO_BARS = 2

const FOUR_ON_FLOOR = [0, 4, 8, 12]
const BACKBEAT = [4, 12]

const SONGS: Readonly<Record<string, Song>> = {
  'demo:llama-drive': {
    bpm: 128,
    chords: [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]],
    lead: 'sawtooth',
    kick: FOUR_ON_FLOOR,
    snare: BACKBEAT,
    bass: [2, 6, 10, 14],
  },
  'demo:dial-up-sunrise': {
    bpm: 96,
    chords: [[38, 57, 62, 65], [46, 58, 62, 65], [41, 57, 60, 65], [48, 55, 60, 64]],
    lead: 'triangle',
    kick: [0, 7, 10],
    snare: BACKBEAT,
    bass: [0, 3, 8, 11],
  },
  'demo:skin-deep': {
    bpm: 140,
    chords: [[40, 59, 64, 67], [36, 60, 64, 67], [43, 59, 62, 67], [38, 57, 62, 66]],
    lead: 'square',
    kick: [0, 6, 10],
    snare: [8],
    bass: [0, 2, 6, 8, 10, 14],
  },
}

const DEMO_TRACKS: readonly Track[] = [
  { id: 'demo:llama-drive', title: 'Llama Drive', durationMs: 90_000 },
  { id: 'demo:dial-up-sunrise', title: 'Dial-Up Sunrise', durationMs: 80_000 },
  { id: 'demo:skin-deep', title: 'Skin Deep', durationMs: 75_000 },
].map((track) => ({ ...track, uri: track.id, artist: 'PacAmp Demo' }))

export const DEMO_LIST: TrackList = { source: 'demo', tracks: DEMO_TRACKS }

export function findSong(trackId: string): Song {
  const song = SONGS[trackId]
  if (!song) throw new Error(`Unknown demo track: ${trackId}`)
  return song
}

export function stepSeconds(song: Song): number {
  return 60 / song.bpm / STEPS_PER_BEAT
}

/** The notes on one 16th-note step. Pure, so seeking is simply a step change. */
export function notesAtStep(song: Song, step: number): readonly Note[] {
  const bar = Math.floor(step / STEPS_PER_BAR)
  const beat = step % STEPS_PER_BAR
  const chord = song.chords[bar % song.chords.length] ?? []
  const [root = 0, ...upper] = chord
  const hasDrums = bar >= INTRO_BARS

  const notes: Note[] = []
  if (hasDrums && song.kick.includes(beat)) notes.push({ kind: 'kick', midi: 0 })
  if (hasDrums && song.snare.includes(beat)) notes.push({ kind: 'snare', midi: 0 })
  if (hasDrums && beat % 2 === 0) notes.push({ kind: 'hat', midi: 0 })
  if (song.bass.includes(beat)) notes.push({ kind: 'bass', midi: root })

  const leadNote = upper[step % upper.length]
  if (leadNote !== undefined) {
    // Every other bar jumps an octave so the arpeggio does not sit still.
    notes.push({ kind: 'lead', midi: leadNote + (bar % 2) * OCTAVE })
  }
  return notes
}
