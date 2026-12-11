import { describe, expect, it } from 'vitest'
import { loadCommonPasswords, masterPasswordProblem } from './masterPassword'
import { COMMON_PASSWORDS } from './commonPasswords'

// Separate file: loading the list changes module state for every test that runs after it.
const GUESSABLE =
  'This password is too common or easy to guess. A passphrase of 4 random words is easier to remember and much stronger.'

describe('common leaked passwords', () => {
  it('only checks the list once it is loaded', async () => {
    expect(masterPasswordProblem('manchesterunited')).toBe('')
    await loadCommonPasswords()
    expect(masterPasswordProblem('manchesterunited')).toBe(GUESSABLE)
  })

  it('refuses list entries in any letter case', async () => {
    await loadCommonPasswords()
    expect(masterPasswordProblem('ManchesterUnited')).toBe(GUESSABLE)
  })

  it('refuses a listed word with digits or symbols added at either end', async () => {
    await loadCommonPasswords()
    expect(masterPasswordProblem('liverpool2024!')).toBe(GUESSABLE)
    expect(masterPasswordProblem('!!Liverpool2024')).toBe(GUESSABLE)
  })

  it('still accepts random passphrases and long unusual passwords', async () => {
    await loadCommonPasswords()
    expect(masterPasswordProblem('tidal-mango-orbit-fence')).toBe('')
    expect(masterPasswordProblem('kettle-mango')).toBe('')
    expect(masterPasswordProblem('correct horse battery')).toBe('')
  })

  it('keeps the list to lowercase entries of 8+ characters with a letter', () => {
    const entries = COMMON_PASSWORDS.split('\n')
    expect(entries.length).toBeGreaterThan(10_000)
    for (const entry of entries) {
      expect(entry.length).toBeGreaterThanOrEqual(8)
      expect(entry).toBe(entry.toLowerCase())
      expect(entry).toMatch(/[a-z]/)
    }
  })
})
