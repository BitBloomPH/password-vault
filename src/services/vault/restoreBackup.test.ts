import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { reactive } from 'vue'
import { VaultService } from './VaultService'
import { BackupService, parseBackup } from '@/services/backup/BackupService'
import { InMemoryStorageAdapter } from '@/test/fakeStorageAdapter'
import { CURRENT_METADATA_VERSION } from './migrations'
import type { VaultBackupFile } from '@/types/vault'

const BACKUP_PASSWORD = 'correct-horse-battery-staple-1'
const DEVICE_PASSWORD = 'device-vault-password-2'
const ENTRY = { type: 'login' as const, title: 'Example', username: 'user', password: 's3cr3t-value', url: '', notes: '' }
const WRONG_SECRET = 'That master password or recovery key does not open this backup. Nothing was changed.'
const DAMAGED = 'This backup is damaged and cannot be restored. Nothing was changed.'

describe('VaultService.restoreBackup', () => {
  let backup: VaultBackupFile
  let recoveryKey: string

  beforeAll(async () => {
    const source = new InMemoryStorageAdapter()
    const sourceVault = new VaultService(source)
    recoveryKey = await sourceVault.setup(BACKUP_PASSWORD)
    await sourceVault.saveEntry(ENTRY)
    backup = await new BackupService(source).createBackup()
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

    await expect(vault.restoreBackup(swapped, BACKUP_PASSWORD)).rejects.toThrow(DAMAGED)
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

  it('restores a backup of an empty vault', async () => {
    const source = new InMemoryStorageAdapter()
    await new VaultService(source).setup(BACKUP_PASSWORD)
    const empty = await new BackupService(source).createBackup()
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
    const file = throughFile(await new BackupService(source).createBackup())

    const target = new VaultService(new InMemoryStorageAdapter())
    await target.restoreBackup(file, BACKUP_PASSWORD)
    const entries = await target.listEntries()
    expect(entries.map((entry) => entry.title)).toEqual(['Example', 'Second'])
    expect(entries[1].notes).toBe('line one\nline two ✓')

    target.lock()
    await target.unlockWithRecoveryKey(key)
    expect(await target.listEntries()).toHaveLength(2)
  })

  it('a backup made before the recovery key check (metadata v1) restores, opens and is stored upgraded', async () => {
    const source = new InMemoryStorageAdapter()
    const sourceVault = new VaultService(source)
    const key = await sourceVault.setup(BACKUP_PASSWORD)
    await sourceVault.saveEntry(ENTRY)
    const old = JSON.parse(JSON.stringify(await new BackupService(source).createBackup()))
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
    const before = throughFile(await new BackupService(source).createBackup())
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
    const before = throughFile(await new BackupService(source).createBackup())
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
