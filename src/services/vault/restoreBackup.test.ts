import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { reactive } from 'vue'
import { VaultService } from './VaultService'
import { BackupService, parseBackup } from '@/services/backup/BackupService'
import { InMemoryStorageAdapter } from '@/test/fakeStorageAdapter'
import { CURRENT_METADATA_VERSION } from './migrations'
import type { StoredVaultEntry, VaultBackupFile } from '@/types/vault'

const BACKUP_PASSWORD = 'correct-horse-battery-staple-1'
const DEVICE_PASSWORD = 'device-vault-password-2'
const ENTRY = { type: 'login' as const, title: 'Example', username: 'user', password: 's3cr3t-value', url: '', notes: '' }
const WRONG_SECRET = 'That master password or recovery key does not open this backup. Nothing was changed.'
const DAMAGED = 'This backup is damaged and cannot be restored. Nothing was changed.'
const ALTERED = 'This backup was changed after it was exported and cannot be restored. Nothing was changed.'

describe('VaultService.restoreBackup', () => {
  let backup: VaultBackupFile
  let recoveryKey: string
  let sourceEntries: StoredVaultEntry[]

  beforeAll(async () => {
    const source = new InMemoryStorageAdapter()
    const sourceVault = new VaultService(source)
    recoveryKey = await sourceVault.setup(BACKUP_PASSWORD)
    await sourceVault.saveEntry(ENTRY)
    sourceEntries = await source.listEntries()
    backup = await new BackupService(source, sourceVault).createBackup()
  })

  let storage: InMemoryStorageAdapter
  let vault: VaultService

  beforeEach(() => {
    storage = new InMemoryStorageAdapter()
    vault = new VaultService(storage)
  })

  /** Gives the device its own vault with one entry, then locks it. */
  async function existingDeviceVault(): Promise<void> {
    await vault.setup(DEVICE_PASSWORD)
    await vault.saveEntry({ ...ENTRY, title: 'On device' })
    vault.lock()
  }

  it('restores onto an empty device with the master password and leaves it unlocked', async () => {
    await vault.restoreBackup(backup, BACKUP_PASSWORD)

    expect(vault.isUnlocked()).toBe(true)
    const entries = await vault.listEntries()
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ password: ENTRY.password })
  })

  it('restores a backup held in Vue reactive state', async () => {
    await vault.restoreBackup(reactive(structuredClone(backup)), BACKUP_PASSWORD)
    expect((await vault.listEntries())[0].title).toBe(ENTRY.title)
  })

  it('restores with the recovery key', async () => {
    await vault.restoreBackup(backup, recoveryKey)
    expect((await vault.listEntries())[0].title).toBe(ENTRY.title)
  })

  it('accepts the recovery key with surrounding whitespace', async () => {
    await vault.restoreBackup(backup, `  ${recoveryKey}\n`)
    expect(vault.isUnlocked()).toBe(true)
  })

  it('the restored vault still opens with the backup master password later', async () => {
    await vault.restoreBackup(backup, recoveryKey)
    vault.lock()
    await vault.unlockWithMasterPassword(BACKUP_PASSWORD)
    expect(await vault.listEntries()).toHaveLength(1)
  })

  it('restores entry dates from the encrypted entries', async () => {
    await vault.restoreBackup(backup, BACKUP_PASSWORD)
    expect(await storage.listEntries()).toEqual(sourceEntries)
  })

  it('leaves the existing vault untouched when either copy of the vault key was changed', async () => {
    await existingDeviceVault()
    const flip = (text: string) => (text[0] === 'A' ? 'B' : 'A') + text.slice(1)
    const badMaster = structuredClone(backup)
    badMaster.metadata.masterWrappedDek.ciphertext = flip(badMaster.metadata.masterWrappedDek.ciphertext)
    const badRecovery = structuredClone(backup)
    badRecovery.metadata.recoveryWrappedDek.ciphertext = flip(badRecovery.metadata.recoveryWrappedDek.ciphertext)

    await expect(vault.restoreBackup(badMaster, BACKUP_PASSWORD)).rejects.toThrow(WRONG_SECRET)
    await expect(vault.restoreBackup(badRecovery, recoveryKey)).rejects.toThrow(WRONG_SECRET)

    expect(vault.isUnlocked()).toBe(false)
    await vault.unlockWithMasterPassword(DEVICE_PASSWORD)
    expect((await vault.listEntries())[0].title).toBe('On device')
  })

  it('records the backup export date as the last backup', async () => {
    await vault.restoreBackup(backup, BACKUP_PASSWORD)
    expect(await storage.getLastBackupAt()).toBe(backup.exportedAt)
  })

  it('leaves the existing vault untouched when the secret is wrong', async () => {
    await existingDeviceVault()
    const metadataBefore = structuredClone(await storage.getMetadata())

    await expect(vault.restoreBackup(backup, 'not-the-right-password')).rejects.toThrow(WRONG_SECRET)

    expect(await storage.getMetadata()).toEqual(metadataBefore)
    expect(await storage.listEntries()).toHaveLength(1)
    expect(await storage.getLastBackupAt()).toBeUndefined()
    expect(vault.isUnlocked()).toBe(false)
    await vault.unlockWithMasterPassword(DEVICE_PASSWORD)
    expect((await vault.listEntries())[0].title).toBe('On device')
  })

  it('rejects the device vault password when it is not the backup password', async () => {
    await existingDeviceVault()
    await expect(vault.restoreBackup(backup, DEVICE_PASSWORD)).rejects.toThrow(WRONG_SECRET)
  })

  it('leaves the existing vault untouched when an entry is damaged', async () => {
    await existingDeviceVault()
    const damaged = structuredClone(backup)
    const ciphertext = damaged.entries[0].payload.ciphertext
    damaged.entries[0].payload.ciphertext = (ciphertext[0] === 'A' ? 'B' : 'A') + ciphertext.slice(1)

    await expect(vault.restoreBackup(damaged, BACKUP_PASSWORD)).rejects.toThrow(DAMAGED)

    expect(await storage.listEntries()).toHaveLength(1)
    await vault.unlockWithMasterPassword(DEVICE_PASSWORD)
    expect((await vault.listEntries())[0].title).toBe('On device')
  })

  it('rejects an entry moved under a different id', async () => {
    const swapped = structuredClone(backup)
    swapped.entries[0].id = 'some-other-id'
    // The manifest catches it; without one, each entry's own id binding still does.
    const { manifest, ...noManifest } = swapped
    void manifest

    await expect(vault.restoreBackup(swapped, BACKUP_PASSWORD)).rejects.toThrow(ALTERED)
    await expect(vault.restoreBackup(noManifest, BACKUP_PASSWORD)).rejects.toThrow(DAMAGED)
    expect(await storage.hasVault()).toBe(false)
  })

  it('replaces the device vault: its entries go and its password no longer opens it', async () => {
    await existingDeviceVault()

    await vault.restoreBackup(backup, BACKUP_PASSWORD)

    expect((await vault.listEntries()).map((entry) => entry.title)).toEqual([ENTRY.title])
    expect(await storage.listEntries()).toHaveLength(1)
    vault.lock()
    await expect(vault.unlockWithMasterPassword(DEVICE_PASSWORD)).rejects.toThrow()
  })

  it("clears the device vault's \"Remind me later\", so the restored vault's key check is not hidden", async () => {
    await existingDeviceVault()
    await vault.snoozeRecoveryCheck()
    const overdue = structuredClone(backup)
    overdue.metadata.recoveryKeyVerifiedAt = new Date(Date.now() - 100 * 24 * 60 * 60 * 1000).toISOString()

    await vault.restoreBackup(overdue, BACKUP_PASSWORD)

    expect(await storage.getRecoveryCheckSnoozedUntil()).toBeUndefined()
    expect((await vault.recoveryCheckStatus()).due).toBe(true)
  })

  it('keeps the snooze when a restore fails', async () => {
    await existingDeviceVault()
    await vault.snoozeRecoveryCheck()
    const snoozedUntil = await storage.getRecoveryCheckSnoozedUntil()

    await expect(vault.restoreBackup(backup, 'not-the-right-password')).rejects.toThrow(WRONG_SECRET)

    expect(await storage.getRecoveryCheckSnoozedUntil()).toBe(snoozedUntil)
  })

  describe('manifest', () => {
    let full: VaultBackupFile
    let older: VaultBackupFile
    let fullVault: VaultService
    let editedId: string

    beforeAll(async () => {
      const source = new InMemoryStorageAdapter()
      fullVault = new VaultService(source)
      await fullVault.setup(BACKUP_PASSWORD)
      const first = await fullVault.saveEntry(ENTRY)
      await fullVault.saveEntry({ ...ENTRY, title: 'Second' })
      older = await new BackupService(source, fullVault).createBackup()
      editedId = first.id
      await fullVault.saveEntry({ ...ENTRY, password: 'changed-later' }, editedId)
      full = await new BackupService(source, fullVault).createBackup()
    })

    /** Expects `tampered` to be refused with the device vault left as it was. */
    async function expectRefused(tampered: VaultBackupFile): Promise<void> {
      await existingDeviceVault()
      await expect(vault.restoreBackup(tampered, BACKUP_PASSWORD)).rejects.toThrow(ALTERED)
      expect(vault.isUnlocked()).toBe(false)
      await vault.unlockWithMasterPassword(DEVICE_PASSWORD)
      expect((await vault.listEntries())[0].title).toBe('On device')
    }

    it('accepts an untouched backup', async () => {
      await vault.restoreBackup(throughFile(full), BACKUP_PASSWORD)
      expect(await vault.listEntries()).toHaveLength(2)
    })

    it('refuses a backup with an entry removed', async () => {
      const tampered = structuredClone(full)
      tampered.entries.pop()
      await expectRefused(tampered)
    })

    it('refuses a backup with an entry swapped for an older copy of it', async () => {
      const tampered = structuredClone(full)
      const index = tampered.entries.findIndex((entry) => entry.id === editedId)
      // The older copy is genuine (same vault key, same id), just out of date.
      tampered.entries[index] = structuredClone(older.entries.find((entry) => entry.id === editedId)!)
      await expectRefused(tampered)
    })

    it('refuses a backup with a changed export date', async () => {
      const tampered = structuredClone(full)
      tampered.exportedAt = new Date(Date.parse(full.exportedAt) + 60_000).toISOString()
      await expectRefused(tampered)
    })

    it("refuses a backup carrying another backup's manifest", async () => {
      await expectRefused({ ...structuredClone(full), manifest: older.manifest })
    })

    it('refuses a damaged manifest', async () => {
      const tampered = structuredClone(full)
      const ciphertext = tampered.manifest!.ciphertext
      tampered.manifest!.ciphertext = (ciphertext[0] === 'A' ? 'B' : 'A') + ciphertext.slice(1)
      await expectRefused(tampered)
    })

    it('restores a backup without a manifest (exported while locked or by an older app)', async () => {
      const { manifest, ...withoutManifest } = structuredClone(full)
      void manifest
      await vault.restoreBackup(withoutManifest, BACKUP_PASSWORD)
      expect(await vault.listEntries()).toHaveLength(2)
    })
  })

  it('restores a backup of an empty vault', async () => {
    const source = new InMemoryStorageAdapter()
    const sourceVault = new VaultService(source)
    await sourceVault.setup(BACKUP_PASSWORD)
    const empty = await new BackupService(source, sourceVault).createBackup()
    await existingDeviceVault()

    await vault.restoreBackup(empty, BACKUP_PASSWORD)

    expect(await vault.listEntries()).toEqual([])
  })
})

/** What a backup file looks like on disk, read back the way the restore screen reads it. */
const throughFile = (backup: unknown) => parseBackup(JSON.stringify(backup, null, 2))

describe('backup file round trip', () => {
  it('a file exported on one device restores on another, with both secrets', async () => {
    const source = new InMemoryStorageAdapter()
    const sourceVault = new VaultService(source)
    const key = await sourceVault.setup(BACKUP_PASSWORD)
    await sourceVault.saveEntry(ENTRY)
    await sourceVault.saveEntry({ ...ENTRY, title: 'Second', notes: 'line one\nline two ✓' })
    const file = throughFile(await new BackupService(source, sourceVault).createBackup())

    const target = new VaultService(new InMemoryStorageAdapter())
    await target.restoreBackup(file, BACKUP_PASSWORD)
    const entries = await target.listEntries()
    expect(entries.map((entry) => entry.title)).toEqual(['Example', 'Second'])
    expect(entries[1].notes).toBe('line one\nline two ✓')

    target.lock()
    await target.unlockWithRecoveryKey(key)
    expect(await target.listEntries()).toHaveLength(2)
  })

  it('a backup made before manifests (backup v1, dated entries) restores with its dates', async () => {
    const source = new InMemoryStorageAdapter()
    const sourceVault = new VaultService(source)
    await sourceVault.setup(BACKUP_PASSWORD)
    await sourceVault.saveEntry(ENTRY)
    const stored = await source.listEntries()
    const old = JSON.parse(JSON.stringify(await new BackupService(source, sourceVault).createBackup()))
    old.version = 1
    delete old.manifest
    old.entries = stored

    const storage = new InMemoryStorageAdapter()
    await new VaultService(storage).restoreBackup(throughFile(old), BACKUP_PASSWORD)
    expect(await storage.listEntries()).toEqual(stored)
  })

  it('a backup made before the recovery key check (metadata v1) restores, opens and is stored upgraded', async () => {
    const source = new InMemoryStorageAdapter()
    const sourceVault = new VaultService(source)
    const key = await sourceVault.setup(BACKUP_PASSWORD)
    await sourceVault.saveEntry(ENTRY)
    const old = JSON.parse(JSON.stringify(await new BackupService(source, sourceVault).createBackup()))
    old.metadata.version = 1
    delete old.metadata.recoveryKeyVerifiedAt

    const storage = new InMemoryStorageAdapter()
    const target = new VaultService(storage)
    await target.restoreBackup(throughFile(old), BACKUP_PASSWORD)

    const stored = await storage.getMetadata()
    expect(stored?.version).toBe(CURRENT_METADATA_VERSION)
    expect(stored?.recoveryKeyVerifiedAt).toBe(stored?.createdAt)
    target.lock()
    await target.unlockWithMasterPassword(BACKUP_PASSWORD)
    expect((await target.listEntries())[0]).toMatchObject({ password: ENTRY.password })
    target.lock()
    await target.unlockWithRecoveryKey(key)
  })

  it('an older backup keeps the master password it was made with', async () => {
    const source = new InMemoryStorageAdapter()
    const sourceVault = new VaultService(source)
    await sourceVault.setup(BACKUP_PASSWORD)
    const before = throughFile(await new BackupService(source, sourceVault).createBackup())
    await sourceVault.changeMasterPassword(BACKUP_PASSWORD, DEVICE_PASSWORD)

    const target = new VaultService(new InMemoryStorageAdapter())
    await expect(target.restoreBackup(before, DEVICE_PASSWORD)).rejects.toThrow(WRONG_SECRET)
    await target.restoreBackup(before, BACKUP_PASSWORD)
    expect(target.isUnlocked()).toBe(true)
  })

  it('an older backup keeps the recovery key it was made with', async () => {
    const source = new InMemoryStorageAdapter()
    const sourceVault = new VaultService(source)
    const oldKey = await sourceVault.setup(BACKUP_PASSWORD)
    const before = throughFile(await new BackupService(source, sourceVault).createBackup())
    const newKey = sourceVault.newRecoveryKey()
    await sourceVault.replaceRecoveryKey(BACKUP_PASSWORD, newKey)

    const target = new VaultService(new InMemoryStorageAdapter())
    await expect(target.restoreBackup(before, newKey)).rejects.toThrow(WRONG_SECRET)
    await target.restoreBackup(before, oldKey)
    expect(target.isUnlocked()).toBe(true)
  })
})

describe('VaultService.storedEntryCount', () => {
  it('counts stored entries without unlocking', async () => {
    const storage = new InMemoryStorageAdapter()
    const vault = new VaultService(storage)
    await vault.setup(DEVICE_PASSWORD)
    await vault.saveEntry(ENTRY)
    await vault.saveEntry({ ...ENTRY, title: 'Second' })
    vault.lock()

    expect(await vault.storedEntryCount()).toBe(2)
  })

  it('is zero when there is no vault', async () => {
    expect(await new VaultService(new InMemoryStorageAdapter()).storedEntryCount()).toBe(0)
  })
})
