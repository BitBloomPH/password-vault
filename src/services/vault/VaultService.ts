import type {
  BackupEntry,
  EncryptedBlob,
  StoredVaultEntry,
  VaultBackupFile,
  VaultEntry,
  VaultEntryInput,
  VaultMetadata,
} from '@/types/vault'
import { bytesToBase64Url, base64UrlToBytes } from '@/utils/encoding'
import { cryptoService, MASTER_KDF_ITERATIONS } from '@/services/crypto/CryptoService'
import type { StorageAdapter } from '@/services/storage/StorageAdapter'
import { indexedDbStorage } from '@/services/storage/IndexedDbStorage'
import { loadCommonPasswords, masterPasswordProblem } from '@/utils/masterPassword'
import { AUTO_LOCK_CHOICES, parseAutoLockMinutes, type AutoLockMinutes } from '@/utils/autoLock'
import { isRecoveryCheckDue, recoveryCheckSnoozeUntil } from '@/utils/recoveryCheck'
import { CURRENT_METADATA_VERSION, migrateVaultMetadata } from './migrations'
import { readEntry, toEntryFields } from './entryTypes'

const MASTER_WRAP_AAD = 'local-password-vault:master-wrap:v1'
const RECOVERY_WRAP_AAD = 'local-password-vault:recovery-wrap:v1'
const entryAad = (id: string) => `local-password-vault:entry:${id}:v1`
const MANIFEST_AAD = 'local-password-vault:backup-manifest:v1'

const WRONG_BACKUP_SECRET =
  'That master password or recovery key does not open this backup. Nothing was changed.'
const DAMAGED_BACKUP = 'This backup is damaged and cannot be restored. Nothing was changed.'
const ALTERED_BACKUP = 'This backup was changed after it was exported and cannot be restored. Nothing was changed.'
const NOT_THIS_RECOVERY_KEY = 'That is not the recovery key for this vault.'

async function assertAcceptableMasterPassword(password: string): Promise<void> {
  // The screens load the list too, but the rule must hold even if they haven't finished.
  await loadCommonPasswords()
  const problem = masterPasswordProblem(password)
  if (problem) throw new Error(problem)
}

/**
 * What a backup manifest records: the export date and each entry's id and IV. A fresh IV is
 * used for every save, so the IV pins the exact version of each entry. Sorted for comparison.
 */
function manifestContent(exportedAt: string, entries: BackupEntry[]) {
  const pairs = entries.map((entry) => [entry.id, entry.payload.iv]).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return { exportedAt, entries: pairs }
}

export class VaultService {
  private dek: CryptoKey | null = null

  constructor(private readonly storage: StorageAdapter) {}

  async isInitialized(): Promise<boolean> {
    return this.storage.hasVault()
  }

  isUnlocked(): boolean {
    return this.dek !== null
  }

  /** A fresh recovery key, shown and confirmed by the user before `setup` stores anything. */
  newRecoveryKey(): string {
    return cryptoService.generateRecoveryKey()
  }

  /**
   * Creates the vault. Pass the recovery key the user has already confirmed they saved
   * (from `newRecoveryKey`); one is generated when omitted. Returns the recovery key.
   */
  async setup(masterPassword: string, recoveryKey = this.newRecoveryKey()): Promise<string> {
    await assertAcceptableMasterPassword(masterPassword)
    if (await this.storage.hasVault()) {
      throw new Error('A vault already exists on this device.')
    }

    let recoveryAesKey: CryptoKey
    try {
      recoveryAesKey = await cryptoService.recoveryKeyToAesKey(recoveryKey)
    } catch {
      throw new Error('Invalid recovery key.')
    }

    const salt = cryptoService.randomSalt()
    const dekBytes = cryptoService.generateDekBytes()

    const masterKey = await cryptoService.deriveMasterKey(
      masterPassword,
      salt,
      MASTER_KDF_ITERATIONS,
    )
    const masterWrappedDek = await cryptoService.encryptBytes(masterKey, dekBytes, MASTER_WRAP_AAD)
    const recoveryWrappedDek = await cryptoService.encryptBytes(
      recoveryAesKey,
      dekBytes,
      RECOVERY_WRAP_AAD,
    )

    const now = new Date().toISOString()
    const metadata: VaultMetadata = {
      id: 'primary',
      version: CURRENT_METADATA_VERSION,
      kdf: {
        name: 'PBKDF2',
        hash: 'SHA-256',
        iterations: MASTER_KDF_ITERATIONS,
        salt: bytesToBase64Url(salt),
      },
      masterWrappedDek,
      recoveryWrappedDek,
      recoveryKeyVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    }

    await this.storage.setMetadata(metadata)
    this.dek = await cryptoService.importAesKey(dekBytes)
    dekBytes.fill(0)

    return recoveryKey
  }

  async unlockWithMasterPassword(masterPassword: string): Promise<void> {
    const metadata = await this.requireMetadata()
    const dekBytes = await this.unwrapWithMasterPassword(metadata, masterPassword)
    try {
      this.dek = await cryptoService.importAesKey(dekBytes)
      // Vaults made by older versions used fewer PBKDF2 iterations. Only an unlock has the
      // password, so re-wrap the vault key at today's strength now.
      if (metadata.kdf.iterations < MASTER_KDF_ITERATIONS) {
        try {
          await this.storage.setMetadata(await this.rewrapForNewPassword(metadata, dekBytes, masterPassword))
        } catch {
          // The vault still opens as before; the upgrade is tried again at the next unlock.
        }
      }
    } finally {
      dekBytes.fill(0)
    }
  }

  async unlockWithRecoveryKey(recoveryKey: string): Promise<void> {
    const metadata = await this.requireMetadata()
    try {
      const key = await cryptoService.recoveryKeyToAesKey(recoveryKey)
      const dekBytes = await cryptoService.decryptBytes(
        key,
        metadata.recoveryWrappedDek,
        RECOVERY_WRAP_AAD,
      )
      this.dek = await cryptoService.importAesKey(dekBytes)
      dekBytes.fill(0)
    } catch {
      throw new Error('Invalid recovery key.')
    }
  }


  async recoverAndResetMasterPassword(recoveryKey: string, newPassword: string): Promise<void> {
    await assertAcceptableMasterPassword(newPassword)
    const metadata = await this.requireMetadata()

    try {
      const recoveryAesKey = await cryptoService.recoveryKeyToAesKey(recoveryKey)
      const dekBytes = await cryptoService.decryptBytes(
        recoveryAesKey,
        metadata.recoveryWrappedDek,
        RECOVERY_WRAP_AAD,
      )

      await this.storage.setMetadata(await this.rewrapForNewPassword(metadata, dekBytes, newPassword))
      this.dek = await cryptoService.importAesKey(dekBytes)
      dekBytes.fill(0)
    } catch {
      throw new Error('Invalid recovery key.')
    }
  }

  /**
   * Replaces this device's vault with `backup`, but only after proving that `secret` (the
   * backup's master password or recovery key) unwraps the backup's DEK and that every entry
   * decrypts. On any failure storage is untouched. On success the vault is left unlocked.
   */
  async restoreBackup(source: VaultBackupFile, secret: string): Promise<void> {
    // Work on a plain copy: callers may pass UI-reactive proxies, which IndexedDB cannot
    // store, and the copy guarantees the data written is exactly the data verified.
    const backup = JSON.parse(JSON.stringify(source)) as VaultBackupFile
    const dekBytes = await this.unwrapBackupDek(backup.metadata, secret)
    let dek: CryptoKey
    try {
      dek = await cryptoService.importAesKey(dekBytes)
    } finally {
      dekBytes.fill(0)
    }

    // The manifest proves no entry was removed, added or swapped for an older copy since export.
    if (backup.manifest) {
      let recorded: unknown
      try {
        recorded = await cryptoService.decryptJson(dek, backup.manifest, MANIFEST_AAD)
      } catch {
        throw new Error(ALTERED_BACKUP)
      }
      if (JSON.stringify(recorded) !== JSON.stringify(manifestContent(backup.exportedAt, backup.entries))) {
        throw new Error(ALTERED_BACKUP)
      }
    }

    // Decrypting every entry proves each is intact, and gives back the dates the file doesn't show.
    let entries: StoredVaultEntry[]
    try {
      entries = await Promise.all(
        backup.entries.map(async ({ id, payload }) => {
          const fields = await cryptoService.decryptJson<Record<string, unknown>>(dek, payload, entryAad(id))
          const date = (value: unknown) => (typeof value === 'string' ? value : backup.exportedAt)
          return { id, payload, createdAt: date(fields.createdAt), updatedAt: date(fields.updatedAt) }
        }),
      )
    } catch {
      throw new Error(DAMAGED_BACKUP)
    }

    await this.storage.replaceVault(backup.metadata, entries)
    await this.storage.setLastBackupAt(backup.exportedAt)
    // A "Remind me later" belonged to the replaced vault; don't let it hide this one's key check.
    await this.storage.setRecoveryCheckSnoozedUntil(undefined)
    this.dek = dek
  }

  /**
   * The encrypted manifest for a backup of `entries` exported at `exportedAt`. Needs the vault
   * key, so it is `undefined` while locked; such a backup restores without the check.
   */
  async backupManifest(exportedAt: string, entries: BackupEntry[]): Promise<EncryptedBlob | undefined> {
    if (!this.dek) return undefined
    return cryptoService.encryptJson(this.dek, manifestContent(exportedAt, entries), MANIFEST_AAD)
  }

  /** Number of stored (encrypted) entries. Non-secret, so it works while locked. */
  async storedEntryCount(): Promise<number> {
    return (await this.storage.listEntries()).length
  }

  lock(): void {
    this.dek = null
  }

  /** Non-secret preference; works while locked. Missing or damaged values give the default. */
  async getAutoLockMinutes(): Promise<AutoLockMinutes> {
    return parseAutoLockMinutes(await this.storage.getAutoLockMinutes())
  }

  async setAutoLockMinutes(minutes: AutoLockMinutes): Promise<void> {
    if (!AUTO_LOCK_CHOICES.includes(minutes)) throw new Error('Unsupported auto-lock time.')
    await this.storage.setAutoLockMinutes(minutes)
  }

  async listEntries(): Promise<VaultEntry[]> {
    const dek = this.requireDek()
    const storedEntries = await this.storage.listEntries()

    // readEntry gives older payloads (no `type`) the login type.
    const entries = await Promise.all(
      storedEntries.map(async (entry) =>
        readEntry(await cryptoService.decryptJson<Record<string, unknown>>(dek, entry.payload, entryAad(entry.id))),
      ),
    )

    return entries.sort((a, b) => a.title.localeCompare(b.title))
  }

  async saveEntry(input: VaultEntryInput, id?: string): Promise<VaultEntry> {
    const dek = this.requireDek()
    const now = new Date().toISOString()
    const entryId = id ?? crypto.randomUUID()

    let createdAt = now
    if (id) {
      const existing = (await this.listEntries()).find((entry) => entry.id === id)
      // Saving would drop the fields this version doesn't know about.
      if (existing?.unsupported) {
        throw new Error('This entry was saved by a newer version of the app. Update the app to edit it.')
      }
      if (existing) createdAt = existing.createdAt
    }

    const entry: VaultEntry = {
      id: entryId,
      // Only this type's fields are encrypted; stray fields are dropped.
      ...toEntryFields(input),
      createdAt,
      updatedAt: now,
    }

    const stored: StoredVaultEntry = {
      id: entry.id,
      payload: await cryptoService.encryptJson(dek, entry, entryAad(entry.id)),
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
    }

    await this.storage.putEntry(stored)
    return entry
  }

  async deleteEntry(id: string): Promise<void> {
    this.requireDek()
    await this.storage.deleteEntry(id)
  }

  /**
   * Re-wraps the DEK under `newPassword` once `currentPassword` proves it can unwrap it.
   * Entries and the recovery wrapper are untouched. A wrong current password changes nothing.
   */
  async changeMasterPassword(currentPassword: string, newPassword: string): Promise<void> {
    await assertAcceptableMasterPassword(newPassword)
    const metadata = await this.requireMetadata()

    const dekBytes = await this.unwrapWithMasterPassword(metadata, currentPassword)
    try {
      await this.storage.setMetadata(await this.rewrapForNewPassword(metadata, dekBytes, newPassword))
      this.dek = await cryptoService.importAesKey(dekBytes)
    } finally {
      dekBytes.fill(0)
    }
  }

  /** Non-secret: when the recovery key was last confirmed and whether to ask again. Works while locked. */
  async recoveryCheckStatus(now = new Date()): Promise<{ verifiedAt: string; due: boolean }> {
    const { recoveryKeyVerifiedAt } = await this.requireMetadata()
    const snoozedUntil = await this.storage.getRecoveryCheckSnoozedUntil()
    return { verifiedAt: recoveryKeyVerifiedAt, due: isRecoveryCheckDue(recoveryKeyVerifiedAt, snoozedUntil, now) }
  }

  /** "Remind me later": hide the recovery key reminder for a week. */
  async snoozeRecoveryCheck(now = new Date()): Promise<void> {
    await this.storage.setRecoveryCheckSnoozedUntil(recoveryCheckSnoozeUntil(now))
  }

  /**
   * Proves the user still has the recovery key by unwrapping the vault key with it, then
   * records the date. Nothing secret is stored. A wrong key changes nothing.
   */
  async verifyRecoveryKey(recoveryKey: string): Promise<void> {
    const metadata = await this.requireMetadata()
    try {
      // Keys copied from notes or email can pick up spaces or line breaks.
      const key = await cryptoService.recoveryKeyToAesKey(recoveryKey.replace(/\s+/g, ''))
      ;(await cryptoService.decryptBytes(key, metadata.recoveryWrappedDek, RECOVERY_WRAP_AAD)).fill(0)
    } catch {
      throw new Error(NOT_THIS_RECOVERY_KEY)
    }
    await this.saveRecoveryKeyConfirmed(metadata)
  }

  /**
   * Re-wraps the vault key under `newRecoveryKey` (from `newRecoveryKey()`, already pasted
   * back by the user). The master password is needed because the unlocked key cannot be
   * exported. The old recovery key stops opening this vault; backups made earlier keep it.
   */
  async replaceRecoveryKey(masterPassword: string, newRecoveryKey: string): Promise<void> {
    const metadata = await this.requireMetadata()
    let newKey: CryptoKey
    try {
      newKey = await cryptoService.recoveryKeyToAesKey(newRecoveryKey)
    } catch {
      throw new Error('Invalid recovery key.')
    }

    const dekBytes = await this.unwrapWithMasterPassword(metadata, masterPassword)
    try {
      metadata.recoveryWrappedDek = await cryptoService.encryptBytes(newKey, dekBytes, RECOVERY_WRAP_AAD)
    } finally {
      dekBytes.fill(0)
    }
    // The user just pasted the new key back, so it counts as a confirmed check.
    await this.saveRecoveryKeyConfirmed(metadata)
  }

  private async saveRecoveryKeyConfirmed(metadata: VaultMetadata): Promise<void> {
    const now = new Date().toISOString()
    await this.storage.setMetadata({ ...metadata, recoveryKeyVerifiedAt: now, updatedAt: now })
    await this.storage.setRecoveryCheckSnoozedUntil(undefined)
  }

  /** The raw DEK, if `password` is the master password. Callers must zero it after use. */
  private async unwrapWithMasterPassword(metadata: VaultMetadata, password: string): Promise<Uint8Array> {
    try {
      const key = await cryptoService.deriveMasterKey(
        password,
        base64UrlToBytes(metadata.kdf.salt),
        metadata.kdf.iterations,
      )
      return await cryptoService.decryptBytes(key, metadata.masterWrappedDek, MASTER_WRAP_AAD)
    } catch {
      throw new Error('Incorrect master password.')
    }
  }

  /** Metadata with the DEK wrapped under a fresh salt and key derived from `newPassword`. */
  private async rewrapForNewPassword(
    metadata: VaultMetadata,
    dekBytes: Uint8Array,
    newPassword: string,
  ): Promise<VaultMetadata> {
    const salt = cryptoService.randomSalt()
    const masterKey = await cryptoService.deriveMasterKey(newPassword, salt, MASTER_KDF_ITERATIONS)
    return {
      ...metadata,
      kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: MASTER_KDF_ITERATIONS, salt: bytesToBase64Url(salt) },
      masterWrappedDek: await cryptoService.encryptBytes(masterKey, dekBytes, MASTER_WRAP_AAD),
      updatedAt: new Date().toISOString(),
    }
  }

  /** Tries `secret` as the backup's recovery key, then as its master password. */
  private async unwrapBackupDek(metadata: VaultMetadata, secret: string): Promise<Uint8Array> {
    try {
      const recoveryAesKey = await cryptoService.recoveryKeyToAesKey(secret)
      return await cryptoService.decryptBytes(recoveryAesKey, metadata.recoveryWrappedDek, RECOVERY_WRAP_AAD)
    } catch {
      // Not this backup's recovery key; try it as a master password below.
    }

    try {
      const masterKey = await cryptoService.deriveMasterKey(
        secret,
        base64UrlToBytes(metadata.kdf.salt),
        metadata.kdf.iterations,
      )
      return await cryptoService.decryptBytes(masterKey, metadata.masterWrappedDek, MASTER_WRAP_AAD)
    } catch {
      throw new Error(WRONG_BACKUP_SECRET)
    }
  }

  /**
   * Reads the vault metadata, upgraded to the current format. An upgrade is saved straight
   * away, so it runs once per format change; a vault from a newer app version is refused.
   */
  private async requireMetadata(): Promise<VaultMetadata> {
    const stored = await this.storage.getMetadata()
    if (!stored) throw new Error('No vault exists on this device.')

    const metadata = migrateVaultMetadata({ ...stored }) as unknown as VaultMetadata
    if (metadata.version !== stored.version) await this.storage.setMetadata(metadata)
    return metadata
  }

  private requireDek(): CryptoKey {
    if (!this.dek) throw new Error('Vault is locked.')
    return this.dek
  }
}

export const vaultService = new VaultService(indexedDbStorage)
