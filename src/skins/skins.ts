/**
 * The two built-in skins. Both share one layout; everything visual lives in
 * classic.css and amber.css behind [data-skin]. Only colors that are painted
 * onto a canvas, which CSS cannot reach, are listed here.
 */
export type SkinId = 'classic' | 'amber'

export interface Skin {
  readonly label: string
  readonly analyzer: {
    /** Bar colors from the bottom row to the top row. */
    readonly ramp: readonly string[]
    readonly peak: string
  }
}

export const SKINS: Readonly<Record<SkinId, Skin>> = {
  classic: {
    label: 'Green',
    analyzer: {
      ramp: ['#2c9a1c', '#5fd12f', '#a6e03c', '#d8cf3a', '#d98a2b', '#d23a1e'],
      peak: '#a9afc4',
    },
  },
  amber: {
    label: 'Amber',
    analyzer: {
      ramp: ['#8f4a14', '#b9631b', '#dd8226', '#f3a544', '#ffcb80'],
      peak: '#e6dfd0',
    },
  },
}

const STORAGE_KEY = 'pacamp.skin'

export function readSkin(): SkinId {
  return localStorage.getItem(STORAGE_KEY) === 'amber' ? 'amber' : 'classic'
}

export function saveSkin(skin: SkinId): void {
  localStorage.setItem(STORAGE_KEY, skin)
}
