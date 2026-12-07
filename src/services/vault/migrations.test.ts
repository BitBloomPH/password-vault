import { describe, expect, it } from 'vitest'
import {
  CURRENT_BACKUP_VERSION,
  CURRENT_METADATA_VERSION,
  migrateBackupFile,
  migrateVaultMetadata,
  runMigrations,
} from './migrations'

const NEWER = 'newer'
const UNSUPPORTED = 'unsupported'

describe('runMigrations', () => {
  // A pretend history: v1 -> v2 renames a field, v2 -> v3 adds one.
  const steps = {
    1: (v: Record<string, unknown>) => {
      const { oldName, ...rest } = v
      return { ...rest, newName: oldName }
    },
    2: (v: Record<string, unknown>) => ({ ...v, added: true }),
  }
  const run = (value: Record<string, unknown>) => runMigrations(value, 3, steps, NEWER, UNSUPPORTED)

  it('applies every step from the stored version up to the current one', () => {
    expect(run({ version: 1, oldName: 'x' })).toEqual({ version: 3, newName: 'x', added: true })
  })

  it('starts from the stored version, skipping earlier steps', () => {
    expect(run({ version: 2, newName: 'x' })).toEqual({ version: 3, newName: 'x', added: true })
  })

  it('returns the current version unchanged', () => {
    const value = { version: 3, newName: 'x' }
    expect(run(value)).toEqual(value)
  })

  it('does not change the value it was given', () => {
    const value = { version: 1, oldName: 'x' }
    run(value)
    expect(value).toEqual({ version: 1, oldName: 'x' })
  })

  it('rejects a version newer than the current one', () => {
    expect(() => run({ version: 4 })).toThrow(NEWER)
  })

  it.each([0, -1, 1.5, '1', null, undefined])('rejects version %s as unsupported', (version) => {
    expect(() => run({ version })).toThrow(UNSUPPORTED)
  })

  it('rejects an old version that has no migration step', () => {
    expect(() => runMigrations({ version: 1 }, 3, { 2: steps[2] }, NEWER, UNSUPPORTED)).toThrow(
      UNSUPPORTED,
    )
  })
})

describe('migrateVaultMetadata', () => {
  it('passes current-version metadata through unchanged', () => {
    const metadata = { id: 'primary', version: CURRENT_METADATA_VERSION, createdAt: 'x' }
    expect(migrateVaultMetadata(metadata)).toEqual(metadata)
  })

  it('upgrades v1 metadata to v2, counting the vault creation as the last key check', () => {
    const v1 = { id: 'primary', version: 1, createdAt: '2026-01-02T03:04:05.000Z', updatedAt: 'u' }
    expect(CURRENT_METADATA_VERSION).toBe(2)
    expect(migrateVaultMetadata(v1)).toEqual({
      ...v1,
      version: 2,
      recoveryKeyVerifiedAt: '2026-01-02T03:04:05.000Z',
    })
  })

  it('rejects metadata from a newer app version', () => {
    expect(() => migrateVaultMetadata({ version: CURRENT_METADATA_VERSION + 1 })).toThrow(
      'This vault was saved by a newer version of the app.',
    )
  })

  it('rejects metadata without a usable version', () => {
    expect(() => migrateVaultMetadata({ id: 'primary' })).toThrow(
      'The vault data on this device is not in a supported format.',
    )
  })
})

describe('migrateBackupFile', () => {
  const backup = () => ({
    format: 'local-password-vault',
    version: CURRENT_BACKUP_VERSION,
    metadata: { id: 'primary', version: CURRENT_METADATA_VERSION },
    entries: [],
  })

  it('passes a current-version backup through unchanged', () => {
    expect(migrateBackupFile(backup())).toEqual(backup())
  })

  it('rejects a backup file from a newer app version', () => {
    expect(() => migrateBackupFile({ ...backup(), version: CURRENT_BACKUP_VERSION + 1 })).toThrow(
      'This backup was created by a newer version of the app.',
    )
  })

  it('rejects a backup whose metadata is from a newer app version', () => {
    const file = backup()
    file.metadata.version = CURRENT_METADATA_VERSION + 1
    expect(() => migrateBackupFile(file)).toThrow('This backup was created by a newer version of the app.')
  })

  it('rejects a backup without a usable version', () => {
    expect(() => migrateBackupFile({ ...backup(), version: 'one' })).toThrow(
      'This file is not a supported Local Vault backup.',
    )
  })

  it('rejects a backup whose metadata has no usable version', () => {
    expect(() => migrateBackupFile({ ...backup(), metadata: {} })).toThrow(
      'This file is not a supported Local Vault backup.',
    )
  })
})
