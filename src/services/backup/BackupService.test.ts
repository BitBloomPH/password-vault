import { beforeAll, describe, expect, it } from 'vitest'
import { BackupService, parseBackup } from './BackupService'
import { VaultService } from '@/services/vault/VaultService'
import { InMemoryStorageAdapter } from '@/test/fakeStorageAdapter'
import type { VaultBackupFile } from '@/types/vault'
import type { DeliveryPlatform } from './deliverBackupFile'
import { CURRENT_BACKUP_VERSION, CURRENT_METADATA_VERSION } from '@/services/vault/migrations'

const MASTER_PASSWORD = 'correct-horse-battery-staple-1'
const ENTRY = { type: 'login' as const, title: 'Example', username: 'user', password: 's3cr3t-value', url: '', notes: '' }
// Every entry type, with values distinctive enough to search the exported text for. Short digit-only
// values (like a bare CVV '417') can appear by chance inside random ids or ciphertext, so every value
// is either long enough that a chance match is practically impossible, or contains a '/' (which
// UUIDs, base64url and ISO dates never do).
const OTHER_ENTRIES = [
  { type: 'wifi' as const, title: 'Home-Network', password: 'wifi-pass-778', security: 'WPA3' as const, notes: 'router-note' },
  {
    type: 'card' as const,
    title: 'Visa-Card',
    cardholder: 'Card-Holder-Name',
    number: '4111111111119876',
    expiry: '07/31',
    cvv: 'cvv-417',
    pin: 'pin-8642',
    notes: 'card-note',
  },
  { type: 'personal' as const, title: 'Gym-Locker', password: 'locker-pass-551', notes: 'personal-note' },
]
const UNSUPPORTED = 'This file is not a supported Local Vault backup.'
const NEWER = 'This backup was created by a newer version of the app.'

describe('BackupService', () => {
  let sourceStorage: InMemoryStorageAdapter
  let sourceVault: VaultService
  let recoveryKey: string
  let validText: string

  beforeAll(async () => {
    sourceStorage = new InMemoryStorageAdapter()
    sourceVault = new VaultService(sourceStorage)
    recoveryKey = await sourceVault.setup(MASTER_PASSWORD)
    await sourceVault.saveEntry(ENTRY)
    for (const entry of OTHER_ENTRIES) await sourceVault.saveEntry(entry)
    validText = JSON.stringify(await new BackupService(sourceStorage, sourceVault).createBackup())
  })

  /** A deep copy of the valid backup, changed by `mutate`, as JSON text. */
  function variant(mutate: (backup: VaultBackupFile & Record<string, unknown>) => void): string {
    const backup = JSON.parse(validText)
    mutate(backup)
    return JSON.stringify(backup)
  }

  it('does not include plaintext entry values in the backup', () => {
    expect(validText).not.toContain(ENTRY.password)
    expect(validText).not.toContain(MASTER_PASSWORD)
    expect(validText).not.toContain(recoveryKey)
  })

  it('does not include any field of any entry type in plaintext', () => {
    for (const entry of OTHER_ENTRIES) {
      for (const [field, value] of Object.entries(entry)) {
        // `type` and `security` are fixed words that could appear by chance; the rest are unique.
        if (field === 'type' || field === 'security') continue
        expect(validText, `${entry.type}.${field}`).not.toContain(value)
      }
    }
  })

  it('exports entries as an id and ciphertext only, with no readable dates', () => {
    const backup = JSON.parse(validText)
    expect(backup.version).toBe(CURRENT_BACKUP_VERSION)
    for (const entry of backup.entries) expect(Object.keys(entry).sort()).toEqual(['id', 'payload'])
  })

  it('adds an encrypted manifest when the vault is unlocked', () => {
    const backup = JSON.parse(validText)
    expect(backup.manifest).toEqual({ iv: expect.any(String), ciphertext: expect.any(String) })
  })

  it('exports without a manifest while the vault is locked', async () => {
    const storage = new InMemoryStorageAdapter()
    const vault = new VaultService(storage)
    await vault.setup(MASTER_PASSWORD)
    await vault.saveEntry(ENTRY)
    vault.lock()

    const backup = await new BackupService(storage, vault).createBackup()
    expect(backup.manifest).toBeUndefined()
    expect(backup.entries).toHaveLength(1)
  })

  it('refuses to create a backup when no vault exists', async () => {
    const storage = new InMemoryStorageAdapter()
    await expect(new BackupService(storage, new VaultService(storage)).createBackup()).rejects.toThrow(
      'No vault exists on this device.',
    )
  })

  describe('exportBackup', () => {
    function platform(result: 'share' | 'cancel' | 'desktop') {
      const delivered: File[] = []
      const p: DeliveryPlatform = {
        prefersShare: () => result !== 'desktop',
        canShareFiles: () => true,
        share: async (data) => {
          if (result === 'cancel') throw new DOMException('dismissed', 'AbortError')
          delivered.push(...(data.files ?? []))
        },
        download: (file) => delivered.push(file),
      }
      return { p, delivered }
    }

    it('delivers a dated .pvault file containing the encrypted backup', async () => {
      const { p, delivered } = platform('share')
      expect(await new BackupService(sourceStorage, sourceVault).exportBackup(p)).toBe('shared')

      expect(delivered).toHaveLength(1)
      expect(delivered[0].name).toMatch(/^local-vault-\d{4}-\d{2}-\d{2}\.pvault$/)
      const restored = parseBackup(await delivered[0].text())
      expect(restored.entries).toHaveLength(1 + OTHER_ENTRIES.length)
      expect(await delivered[0].text()).not.toContain(ENTRY.password)
    })

    it('records the export as the last backup when shared or downloaded', async () => {
      for (const mode of ['share', 'desktop'] as const) {
        const storage = new InMemoryStorageAdapter()
        const vault = new VaultService(storage)
        await vault.setup(MASTER_PASSWORD)
        const backups = new BackupService(storage, vault)

        await backups.exportBackup(platform(mode).p)
        expect(await backups.getLastBackupAt()).toBeDefined()
      }
    })

    it('does not record a backup when the share sheet is dismissed', async () => {
      const storage = new InMemoryStorageAdapter()
      const vault = new VaultService(storage)
      await vault.setup(MASTER_PASSWORD)
      const backups = new BackupService(storage, vault)

      expect(await backups.exportBackup(platform('cancel').p)).toBe('cancelled')
      expect(await backups.getLastBackupAt()).toBeUndefined()
    })
  })

  describe('parseBackup', () => {
    it('accepts a backup it created', () => {
      expect(parseBackup(validText)).toEqual(JSON.parse(validText))
    })

    it('rejects a file that is not JSON', () => {
      expect(() => parseBackup('not json')).toThrow(UNSUPPORTED)
    })

    it('rejects JSON in the wrong format', () => {
      expect(() => parseBackup(variant((b) => (b.format = 'something-else' as never)))).toThrow(UNSUPPORTED)
    })

    it('rejects a backup file version newer than this app', () => {
      expect(() => parseBackup(variant((b) => (b.version = (CURRENT_BACKUP_VERSION + 1) as never)))).toThrow(NEWER)
    })

    it('rejects vault metadata newer than this app', () => {
      expect(() =>
        parseBackup(variant((b) => (b.metadata.version = (CURRENT_METADATA_VERSION + 1) as never))),
      ).toThrow(NEWER)
    })

    it('accepts a backup made before the recovery key check existed (metadata v1)', () => {
      const old = variant((b) => {
        const metadata = b.metadata as unknown as Record<string, unknown>
        metadata.version = 1
        delete metadata.recoveryKeyVerifiedAt
      })
      const parsed = parseBackup(old)
      expect(parsed.metadata.version).toBe(CURRENT_METADATA_VERSION)
      expect(parsed.metadata.recoveryKeyVerifiedAt).toBe(parsed.metadata.createdAt)
    })

    it('rejects metadata without a recovery key check date', () => {
      expect(() =>
        parseBackup(variant((b) => delete (b.metadata as unknown as Record<string, unknown>).recoveryKeyVerifiedAt)),
      ).toThrow(UNSUPPORTED)
    })

    it('rejects an entry without an IV', () => {
      const text = variant((b) => delete (b.entries[0].payload as Partial<{ iv: string }>).iv)
      expect(() => parseBackup(text)).toThrow(UNSUPPORTED)
    })

    it('rejects an entry without a payload', () => {
      const text = variant((b) => delete (b.entries[0] as Partial<{ payload: unknown }>).payload)
      expect(() => parseBackup(text)).toThrow(UNSUPPORTED)
    })

    it('accepts a backup made before manifests existed (backup v1, entries with dates)', () => {
      const old = variant((b) => {
        const file = b as unknown as Record<string, unknown>
        file.version = 1
        delete file.manifest
        for (const entry of b.entries as unknown as Record<string, unknown>[]) {
          entry.createdAt = b.exportedAt
          entry.updatedAt = b.exportedAt
        }
      })
      const parsed = parseBackup(old)
      expect(parsed.version).toBe(CURRENT_BACKUP_VERSION)
      expect(parsed.manifest).toBeUndefined()
    })

    it('rejects a manifest that is not an encrypted blob', () => {
      expect(() => parseBackup(variant((b) => ((b as Record<string, unknown>).manifest = 'x')))).toThrow(UNSUPPORTED)
    })

    it('rejects duplicate entry ids', () => {
      const text = variant((b) => b.entries.push({ ...b.entries[0] }))
      expect(() => parseBackup(text)).toThrow(UNSUPPORTED)
    })

    it('rejects metadata without a master-wrapped key', () => {
      const text = variant((b) => delete (b.metadata as Partial<VaultBackupFile['metadata']>).masterWrappedDek)
      expect(() => parseBackup(text)).toThrow(UNSUPPORTED)
    })

    it('rejects JSON that is not an object', () => {
      expect(() => parseBackup('null')).toThrow(UNSUPPORTED)
      expect(() => parseBackup(`[${validText}]`)).toThrow(UNSUPPORTED)
    })

    it('rejects a backup without an export date', () => {
      expect(() => parseBackup(variant((b) => delete (b as Partial<VaultBackupFile>).exportedAt))).toThrow(UNSUPPORTED)
    })

    it('rejects entries that are not a list', () => {
      expect(() => parseBackup(variant((b) => (b.entries = {} as never)))).toThrow(UNSUPPORTED)
    })

    it('rejects a key-derivation method this app does not support', () => {
      expect(() => parseBackup(variant((b) => (b.metadata.kdf.name = 'Argon2id' as never)))).toThrow(UNSUPPORTED)
      expect(() => parseBackup(variant((b) => (b.metadata.kdf.hash = 'SHA-1' as never)))).toThrow(UNSUPPORTED)
    })

    it('rejects unusable KDF iterations', () => {
      expect(() => parseBackup(variant((b) => (b.metadata.kdf.iterations = 0)))).toThrow(UNSUPPORTED)
      expect(() => parseBackup(variant((b) => (b.metadata.kdf.iterations = 1.5)))).toThrow(UNSUPPORTED)
      // A crafted file must not be able to freeze the device during the password check.
      expect(() => parseBackup(variant((b) => (b.metadata.kdf.iterations = 1e12)))).toThrow(UNSUPPORTED)
    })
  })
})
