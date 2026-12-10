import { describe, expect, it } from 'vitest'
import { MASTER_PASSWORD_MIN_LENGTH, masterPasswordProblem } from './masterPassword'

const TOO_SHORT = 'Use a master password of at least 12 characters.'
const GUESSABLE =
  'This password is too common or easy to guess. A passphrase of 4 random words is easier to remember and much stronger.'

describe('masterPasswordProblem', () => {
  it('requires at least 12 characters', () => {
    expect(MASTER_PASSWORD_MIN_LENGTH).toBe(12)
    expect(masterPasswordProblem('kettle-mang')).toBe(TOO_SHORT)
    expect(masterPasswordProblem('kettle-mango')).toBe('')
  })

  it('has no character-type rules', () => {
    expect(masterPasswordProblem('correct horse battery')).toBe('')
  })

  it('counts emoji and accented letters as single characters', () => {
    // 10 letters and an emoji: 12 UTF-16 code units but only 11 characters.
    expect(masterPasswordProblem('kettlemang🔒')).toBe(TOO_SHORT)
    expect(masterPasswordProblem('kettlemango🔒')).toBe('')
    expect(masterPasswordProblem('café crème brûlée')).toBe('')
  })

  it('rejects a password that is only spaces', () => {
    expect(masterPasswordProblem(' '.repeat(20))).toBe(TOO_SHORT)
  })

  it('accepts passphrases and random passwords', () => {
    for (const ok of [
      'tidal-mango-orbit-fence',
      'my dog rex loves toast',
      'Brisbane-blue-kettle',
      'k7#Rp2!xQm9z',
      'correct-horse-battery-staple-1',
    ]) {
      expect(masterPasswordProblem(ok), ok).toBe('')
    }
  })

  it('rejects common passwords, including with numbers, symbols and letter swaps', () => {
    for (const weak of [
      'Password1234',
      'P@ssw0rd2026',
      'Summer2026!!',
      '2026Summer!!',
      'iloveyou1234',
      'Welcome2026!',
      'passwordpassword',
      'monkeydragon12',
      'L3tm31n!2026',
    ]) {
      expect(masterPasswordProblem(weak), weak).toBe(GUESSABLE)
    }
  })

  it('rejects repeated characters and short repeating patterns', () => {
    for (const weak of ['aaaaaaaaaaaa', 'abababababab', '111111111111', 'abcabcabcabc']) {
      expect(masterPasswordProblem(weak), weak).toBe(GUESSABLE)
    }
  })

  it('rejects keyboard rows and alphabet or number runs', () => {
    for (const weak of ['abcdefghijkl', 'qwertyuiopas', 'asdfghjkl123', 'zyxwvutsrqpo', 'abc123456789']) {
      expect(masterPasswordProblem(weak), weak).toBe(GUESSABLE)
    }
  })

  it('rejects passwords with no letters, such as dates and phone numbers', () => {
    for (const weak of ['040412345678', '12/04/1987!!', '0412 345 678']) {
      expect(masterPasswordProblem(weak), weak).toBe(GUESSABLE)
    }
  })
})
