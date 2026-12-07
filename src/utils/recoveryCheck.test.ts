import { describe, expect, it } from 'vitest'
import {
  RECOVERY_CHECK_EVERY_DAYS,
  RECOVERY_CHECK_SNOOZE_DAYS,
  isRecoveryCheckDue,
  recoveryCheckSnoozeUntil,
} from './recoveryCheck'

const DAY = 24 * 60 * 60 * 1000
const NOW = new Date('2026-12-06T09:00:00.000Z')
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString()
const daysAhead = (days: number) => new Date(NOW.getTime() + days * DAY).toISOString()

describe('isRecoveryCheckDue', () => {
  it('asks every 90 days, snoozes for 7', () => {
    expect(RECOVERY_CHECK_EVERY_DAYS).toBe(90)
    expect(RECOVERY_CHECK_SNOOZE_DAYS).toBe(7)
  })

  it('is not due within 90 days of the last check', () => {
    expect(isRecoveryCheckDue(daysAgo(89), undefined, NOW)).toBe(false)
  })

  it('is due once 90 days have passed', () => {
    expect(isRecoveryCheckDue(daysAgo(90), undefined, NOW)).toBe(true)
  })

  it('is not due while snoozed', () => {
    expect(isRecoveryCheckDue(daysAgo(120), daysAhead(1), NOW)).toBe(false)
  })

  it('is due again when the snooze has run out', () => {
    expect(isRecoveryCheckDue(daysAgo(120), daysAgo(1), NOW)).toBe(true)
  })

  it('treats an unreadable last-check date as due', () => {
    expect(isRecoveryCheckDue('not a date', undefined, NOW)).toBe(true)
  })

  it('ignores an unreadable snooze date', () => {
    expect(isRecoveryCheckDue(daysAgo(120), 'not a date', NOW)).toBe(true)
  })
})

describe('recoveryCheckSnoozeUntil', () => {
  it('is 7 days from now', () => {
    expect(recoveryCheckSnoozeUntil(NOW)).toBe(daysAhead(7))
  })
})
