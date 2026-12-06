import { describe, expect, it } from 'vitest'
import { AUTO_LOCK_CHOICES, DEFAULT_AUTO_LOCK_MINUTES, parseAutoLockMinutes, shouldAutoLock } from './autoLock'

const MINUTE = 60_000

describe('shouldAutoLock', () => {
  const last = 1_000_000

  it('stays unlocked before the time is up', () => {
    expect(shouldAutoLock(last, last + 5 * MINUTE - 1, 5)).toBe(false)
  })

  it('locks once the time is up', () => {
    expect(shouldAutoLock(last, last + 5 * MINUTE, 5)).toBe(true)
  })

  it('locks after a long gap, e.g. returning from the background', () => {
    expect(shouldAutoLock(last, last + 3 * 60 * MINUTE, 15)).toBe(true)
  })

  it('does not lock if the clock went backwards', () => {
    expect(shouldAutoLock(last, last - 10 * MINUTE, 1)).toBe(false)
  })
})

describe('parseAutoLockMinutes', () => {
  it('defaults to 5 minutes, one of the choices', () => {
    expect(DEFAULT_AUTO_LOCK_MINUTES).toBe(5)
    expect(AUTO_LOCK_CHOICES).toContain(DEFAULT_AUTO_LOCK_MINUTES)
  })

  it.each([1, 5, 15])('accepts the %s minute choice', (minutes) => {
    expect(parseAutoLockMinutes(minutes)).toBe(minutes)
  })

  it.each([undefined, null, 0, 2, 60, -5, '5', Number.NaN])('falls back to the default for %s', (value) => {
    expect(parseAutoLockMinutes(value)).toBe(DEFAULT_AUTO_LOCK_MINUTES)
  })
})
