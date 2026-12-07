import { describe, expect, it } from 'vitest'
import {
  countChangesSinceBackup,
  describeBackupAge,
  describeUnbackedChanges,
  BACKUP_STALE_AFTER_DAYS,
} from './backupAge'

// Dates are built from local components so the tests hold in every time zone.
const NOW = new Date(2026, 10, 13, 8, 0) // 13 Nov, 8:00 am local
const at = (day: number, hour: number) => new Date(2026, 10, day, hour, 0).toISOString()

describe('describeBackupAge', () => {
  it('flags a vault that was never exported', () => {
    expect(describeBackupAge(undefined, NOW)).toEqual({ label: 'No backup exported yet', stale: true })
  })

  it('describes a backup made earlier today', () => {
    expect(describeBackupAge(at(13, 1), NOW)).toEqual({ label: 'Last backup: today', stale: false })
  })

  it('uses calendar days: 11 pm last night is "yesterday", not "today"', () => {
    expect(describeBackupAge(at(12, 23), NOW)).toEqual({ label: 'Last backup: yesterday', stale: false })
  })

  it('counts calendar days for older backups', () => {
    expect(describeBackupAge(at(10, 23), NOW).label).toBe('Last backup: 3 days ago')
  })

  it('becomes stale after the threshold', () => {
    expect(describeBackupAge(at(13 - (BACKUP_STALE_AFTER_DAYS - 1), 12), NOW).stale).toBe(false)
    expect(describeBackupAge(at(13 - BACKUP_STALE_AFTER_DAYS, 12), NOW)).toEqual({
      label: `Last backup: ${BACKUP_STALE_AFTER_DAYS} days ago`,
      stale: true,
    })
  })

  it('treats an unreadable date as never exported', () => {
    expect(describeBackupAge('garbage', NOW).stale).toBe(true)
  })
})

describe('countChangesSinceBackup', () => {
  const entry = (day: number, hour: number) => ({ updatedAt: at(day, hour) })

  it('counts every entry when no backup was ever exported', () => {
    expect(countChangesSinceBackup([entry(1, 9), entry(2, 9)], undefined)).toBe(2)
  })

  it('counts only entries added or edited after the backup', () => {
    const entries = [entry(10, 9), entry(12, 9), entry(13, 7)]
    expect(countChangesSinceBackup(entries, at(11, 12))).toBe(2)
  })

  it('is zero right after a backup', () => {
    expect(countChangesSinceBackup([entry(10, 9), entry(11, 9)], at(12, 0))).toBe(0)
  })

  it('is zero for an empty vault', () => {
    expect(countChangesSinceBackup([], undefined)).toBe(0)
  })

  it('treats an unreadable backup date as never exported', () => {
    expect(countChangesSinceBackup([entry(10, 9)], 'garbage')).toBe(1)
  })

  it('counts an entry with an unreadable date, to be safe', () => {
    expect(countChangesSinceBackup([{ updatedAt: 'garbage' }], at(12, 0))).toBe(1)
  })
})

describe('describeUnbackedChanges', () => {
  it('is empty when there is nothing unsaved', () => {
    expect(describeUnbackedChanges(0)).toBe('')
  })

  it('uses singular and plural wording', () => {
    expect(describeUnbackedChanges(1)).toBe('1 change not in your backup')
    expect(describeUnbackedChanges(3)).toBe('3 changes not in your backup')
  })
})
