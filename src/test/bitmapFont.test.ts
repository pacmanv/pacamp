import { expect, test } from 'vitest'
import { bitmapPath, canRenderAsBitmap, toBitmapText } from '../components/bitmapFont'
import { toBars } from '../components/MiniAnalyzer'

test('uppercases, strips accents and flattens typographic punctuation', () => {
  expect(toBitmapText('Motörhead – “Ace”…')).toBe('MOTORHEAD - "ACE"...')
})

test('accepts ordinary titles and rejects scripts without glyphs', () => {
  expect(canRenderAsBitmap("13. SOJA - Sorry (4:51) & Friends' #1!")).toBe(true)
  expect(canRenderAsBitmap('夜に駆ける')).toBe(false)
})

test('draws one square per lit pixel, offset by character', () => {
  expect(bitmapPath('..')).toBe('M1 5h1v1h-1zM6 5h1v1h-1z')
  expect(bitmapPath(' ')).toBe('')
})

test('groups spectrum bins into the requested number of 0 to 1 levels', () => {
  const silent = toBars(new Uint8Array(512), 19)
  const loud = toBars(new Uint8Array(512).fill(255), 19)
  expect(silent).toEqual(Array(19).fill(0))
  expect(loud).toEqual(Array(19).fill(1))
})
