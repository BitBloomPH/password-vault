/**
 * Upgrades stored vault metadata and backup files from older format versions.
 *
 * Each step upgrades a value from version N to N + 1; the runner sets the new version
 * number itself, so a step only reshapes the data. To change a format: bump its CURRENT_* constant,
 * add the step keyed by the old version, and set the `version` type in `types/vault.ts` to
 * the new number (code only ever sees the current version; older data is migrated on read).
 */

export const CURRENT_METADATA_VERSION = 2
export const CURRENT_BACKUP_VERSION = 2

type Json = Record<string, unknown>
type Migration = (value: Json) => Json

const metadataMigrations: Record<number, Migration> = {
  // v2 adds the date the recovery key was last confirmed. Older vaults count from creation.
  1: (metadata) => ({ ...metadata, recoveryKeyVerifiedAt: metadata.createdAt }),
}
const backupMigrations: Record<number, Migration> = {
  // v2 adds an optional manifest and drops readable entry dates. v1 has no manifest; its entry
  // dates are left in place and ignored, since restore reads them from the encrypted entries.
  1: (file) => file,
}

const NEWER_VAULT = 'This vault was saved by a newer version of the app. Update the app, then try again.'
const UNSUPPORTED_VAULT = 'The vault data on this device is not in a supported format.'
const NEWER_BACKUP = 'This backup was created by a newer version of the app. Update the app, then try again.'
const UNSUPPORTED_BACKUP = 'This file is not a supported Local Vault backup.'

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Runs the steps from `value.version` up to `current`. Exported for tests. */
export function runMigrations(
  value: Json,
  current: number,
  steps: Record<number, Migration>,
  newerMessage: string,
  unsupportedMessage: string,
): Json {
  let version = value.version
  if (!Number.isInteger(version) || (version as number) < 1) throw new Error(unsupportedMessage)
  if ((version as number) > current) throw new Error(newerMessage)

  let result = value
  while ((version as number) < current) {
    const step = steps[version as number]
    if (!step) throw new Error(unsupportedMessage)
    version = (version as number) + 1
    result = { ...step(result), version }
  }
  return result
}

/** Brings metadata read from device storage up to the current version. */
export function migrateVaultMetadata(value: Json): Json {
  return runMigrations(value, CURRENT_METADATA_VERSION, metadataMigrations, NEWER_VAULT, UNSUPPORTED_VAULT)
}

/**
 * Brings a parsed backup file up to the current version, including the vault metadata
 * inside it (which has its own version). Structure is checked afterwards by `parseBackup`.
 */
export function migrateBackupFile(value: Json): Json {
  // Check both versions before running anything, so a newer metadata version reports
  // "newer app" rather than whatever a backup step would make of it.
  const metadata = value.metadata
  if (isObject(metadata) && Number.isInteger(metadata.version) && (metadata.version as number) > CURRENT_METADATA_VERSION) {
    throw new Error(NEWER_BACKUP)
  }

  const file = runMigrations(value, CURRENT_BACKUP_VERSION, backupMigrations, NEWER_BACKUP, UNSUPPORTED_BACKUP)
  if (!isObject(file.metadata)) throw new Error(UNSUPPORTED_BACKUP)
  return {
    ...file,
    metadata: runMigrations(file.metadata, CURRENT_METADATA_VERSION, metadataMigrations, NEWER_BACKUP, UNSUPPORTED_BACKUP),
  }
}
