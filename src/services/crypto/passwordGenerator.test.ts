import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PASSWORD_LENGTH,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  generatePassphrase,
  generatePassword,
  pickPassphrase,
  randomIndex,
} from './passwordGenerator'
import { EFF_WORDS } from './effWordlist'
import { masterPasswordProblem } from '@/utils/masterPassword'

const UPPER = /[A-Z]/
const LOWER = /[a-z]/
const DIGIT = /[0-9]/
const SYMBOL = /[!#$%&*+\-=?@^_]/
const LOOK_ALIKES = /[0O1lI]/
const ALLOWED_WITH_SYMBOLS = /^[A-Za-z0-9!#$%&*+\-=?@^_]+$/

describe('generatePassword', () => {
  it('defaults to 20 characters within a 12–64 range', () => {
    expect(DEFAULT_PASSWORD_LENGTH).toBe(20)
    expect(MIN_PASSWORD_LENGTH).toBe(12)
    expect(MAX_PASSWORD_LENGTH).toBe(64)
    expect(generatePassword()).toHaveLength(20)
  })

  it.each([12, 33, 64])('makes a password of length %s', (length) => {
    expect(generatePassword({ length, symbols: true })).toHaveLength(length)
  })

  it('always includes upper, lower, digit and symbol, and only allowed characters', () => {
    for (let i = 0; i < 200; i++) {
      const password = generatePassword({ length: 12, symbols: true })
      expect(password).toMatch(UPPER)
      expect(password).toMatch(LOWER)
      expect(password).toMatch(DIGIT)
      expect(password).toMatch(SYMBOL)
      expect(password).toMatch(ALLOWED_WITH_SYMBOLS)
    }
  })

  it('leaves symbols out when switched off', () => {
    for (let i = 0; i < 200; i++) {
      const password = generatePassword({ length: 12, symbols: false })
      expect(password).toMatch(/^[A-Za-z0-9]+$/)
      expect(password).toMatch(UPPER)
      expect(password).toMatch(LOWER)
      expect(password).toMatch(DIGIT)
    }
  })

  it('never uses look-alike characters (0 O 1 l I)', () => {
    const many = Array.from({ length: 200 }, () => generatePassword({ length: 64, symbols: true })).join('')
    expect(many).not.toMatch(LOOK_ALIKES)
  })

  it('does not repeat itself', () => {
    const passwords = new Set(Array.from({ length: 100 }, () => generatePassword()))
    expect(passwords.size).toBe(100)
  })

  it('does not always put the required characters in the same places', () => {
    // The first four are picked one per class, then shuffled; check the shuffle happens.
    const firstIsUpper = Array.from({ length: 200 }, () => UPPER.test(generatePassword()[0]))
    expect(firstIsUpper).toContain(true)
    expect(firstIsUpper).toContain(false)
  })

  it.each([11, 65, 20.5, Number.NaN])('refuses length %s', (length) => {
    expect(() => generatePassword({ length, symbols: true })).toThrow('Choose a length from 12 to 64.')
  })
})

describe('randomIndex', () => {
  /** A random source that hands out the given 32-bit values in order. */
  function sequence(values: number[]) {
    let i = 0
    return (array: Uint32Array<ArrayBuffer>) => {
      array[0] = values[i++]
      return array
    }
  }

  it('maps a random value into the range', () => {
    expect(randomIndex(10, sequence([7]))).toBe(7)
    expect(randomIndex(10, sequence([23]))).toBe(3)
  })

  it('skips values from the uneven top of the range, so every index is equally likely', () => {
    // 2^32 is not a multiple of 10: the last 6 values (2^32 - 6 .. 2^32 - 1) would favour 0–5.
    const top = 2 ** 32 - 1
    expect(randomIndex(10, sequence([top, top - 5, 4]))).toBe(4)
  })
})

describe('EFF word list', () => {
  it('has 7,776 different words', () => {
    expect(EFF_WORDS).toHaveLength(7776)
    expect(new Set(EFF_WORDS).size).toBe(7776)
    expect(EFF_WORDS.every((word) => /^[a-z-]{3,9}$/.test(word))).toBe(true)
  })
})

describe('pickPassphrase', () => {
  it('joins the chosen words with hyphens', () => {
    // A fixed "random" source: each draw returns the next value.
    const values = [0, 1, 2, 3]
    const random = (array: Uint32Array<ArrayBuffer>) => ((array[0] = values.shift()!), array)
    expect(pickPassphrase(['apple', 'brick', 'cloud', 'delta', 'ember'], 4, random)).toBe('apple-brick-cloud-delta')
  })
})

describe('generatePassphrase', () => {
  it('gives 4 words from the EFF list that pass the master password rules', async () => {
    for (let i = 0; i < 20; i++) {
      const passphrase = await generatePassphrase()
      // Split on the 3 separators only: a few list words (t-shirt, yo-yo) contain a hyphen.
      expect(EFF_WORDS.some((word) => passphrase.startsWith(word + '-'))).toBe(true)
      expect(masterPasswordProblem(passphrase), passphrase).toBe('')
    }
  })

  it('differs between calls', async () => {
    const results = new Set(await Promise.all(Array.from({ length: 10 }, () => generatePassphrase())))
    expect(results.size).toBe(10)
  })
})
