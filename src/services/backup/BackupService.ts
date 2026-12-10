import type { VaultBackupFile } from '@/types/vault'
import type { StorageAdapter } from '@/services/storage/StorageAdapter'
import { indexedDbStorage } from '@/services/storage/IndexedDbStorage'
import { vaultService, type VaultService } from '@/services/vault/VaultService'
import { localDateStamp } from '@/utils/dateStamp'
import {
  browserPlatform,
  deliverBackupFile,
  type DeliveryPlatform,
  type DeliveryResult,
} from './deliverBackupFile'
import {
  CURRENT_BACKUP_VERSION,
  CURRENT_METADATA_VERSION,
  migrateBackupFile,
} from '@/services/vault/migrations'

const UNSUPPORTED_FILE = 'This file is not a supported Local Vault backup.'

/** Upper bound so a crafted file cannot freeze the device during the password check. */
const MAX_KDF_ITERATIONS = 10_000_000

type Json = Record<string, unknown>

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0
const isBlob = (value: unknown): boolean => isObject(value) && isText(value.iv) && isText(value.ciphertext)

function isMetadata(value: unknown): boolean {
  if (!isObject(value) || value.id !== 'primary' || value.version !== CURRENT_METADATA_VERSION) return false
  const kdf = value.kdf
  return (
    isObject(kdf) &&
    kdf.name === 'PBKDF2' &&
    kdf.hash === 'SHA-256' &&
    Number.isSafeInteger(kdf.iterations) &&
    (kdf.iterations as number) > 0 &&
    (kdf.iterations as number) <= MAX_KDF_ITERATIONS &&
    isText(kdf.salt) &&
    isBlob(value.masterWrappedDek) &&
    isBlob(value.recoveryWrappedDek) &&
    isText(value.recoveryKeyVerifiedAt) &&
    isText(value.createdAt) &&
    isText(value.updatedAt)
  )
}

// v1 entries also carry readable dates; they are ignored (restore reads them from the payload).
const isEntry = (value: unknown): boolean => isObject(value) && isText(value.id) && isBlob(value.payload)

/**
 * Parses and strictly checks a backup file's structure. It does not decrypt anything;
 * `VaultService.restoreBackup` proves the secret and ciphertext before storage is touched.
 */
export function parseBackup(text: string): VaultBackupFile {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error(UNSUPPORTED_FILE)
  }

  if (!isObject(parsed) || parsed.format !== 'local-password-vault') throw new Error(UNSUPPORTED_FILE)

  // Upgrade older backups (and refuse newer ones) first, then check the current structure.
  const backup = migrateBackupFile(parsed)

  const entries = backup.entries
  if (
    backup.version !== CURRENT_BACKUP_VERSION ||
    !isText(backup.exportedAt) ||
    !isMetadata(backup.metadata) ||
    !Array.isArray(entries) ||
    !entries.every(isEntry) ||
    new Set(entries.map((entry: Json) => entry.id)).size !== entries.length ||
    (backup.manifest !== undefined && !isBlob(backup.manifest))
  ) {
    throw new Error(UNSUPPORTED_FILE)
  }

  return backup as unknown as VaultBackupFile
}

export class BackupService {
  constructor(
    private readonly storage: StorageAdapter,
    private readonly vault: Pick<VaultService, 'backupManifest'>,
  ) {}

  async createBackup(): Promise<VaultBackupFile> {
    const metadata = await this.storage.getMetadata()
    if (!metadata) throw new Error('No vault exists on this device.')

    const exportedAt = new Date().toISOString()
    // Only id and ciphertext: the dates stay inside the encrypted payload.
    const entries = (await this.storage.listEntries()).map(({ id, payload }) => ({ id, payload }))
    const backup: VaultBackupFile = {
      format: 'local-password-vault',
      version: CURRENT_BACKUP_VERSION,
      exportedAt,
      metadata,
      entries,
    }
    const manifest = await this.vault.backupManifest(exportedAt, entries)
    if (manifest) backup.manifest = manifest
    return backup
  }

  /**
   * Hands the encrypted backup to the user (share sheet on iPhone, download elsewhere).
   * The export only counts as the last backup when it was not cancelled.
   */
  async exportBackup(platform: DeliveryPlatform = browserPlatform): Promise<DeliveryResult> {
    const backup = await this.createBackup()
    const file = new File(
      [JSON.stringify(backup, null, 2)],
      `local-vault-${localDateStamp(new Date(backup.exportedAt))}.pvault`,
      { type: 'application/json' },
    )
    const result = await deliverBackupFile(file, platform)
    if (result !== 'cancelled') await this.storage.setLastBackupAt(backup.exportedAt)
    return result
  }

  async getLastBackupAt(): Promise<string | undefined> {
    return this.storage.getLastBackupAt()
  }
}

export const backupService = new BackupService(indexedDbStorage, vaultService)
