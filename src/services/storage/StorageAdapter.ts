import type { StoredVaultEntry, VaultMetadata } from '@/types/vault'

export interface StorageAdapter {
  hasVault(): Promise<boolean>
  getMetadata(): Promise<VaultMetadata | undefined>
  setMetadata(metadata: VaultMetadata): Promise<void>
  listEntries(): Promise<StoredVaultEntry[]>
  putEntry(entry: StoredVaultEntry): Promise<void>
  deleteEntry(id: string): Promise<void>
  clearEntries(): Promise<void>
  /** Replaces the whole vault in one step (used by restore). */
  replaceVault(metadata: VaultMetadata, entries: StoredVaultEntry[]): Promise<void>
  /** Non-secret: ISO timestamp of the last export or restored backup. */
  getLastBackupAt(): Promise<string | undefined>
  setLastBackupAt(isoTimestamp: string): Promise<void>
  /** Non-secret preference: minutes of inactivity before the vault locks itself. */
  getAutoLockMinutes(): Promise<number | undefined>
  setAutoLockMinutes(minutes: number): Promise<void>
  /** Non-secret: ISO time until which the recovery key reminder is hidden. `undefined` clears it. */
  getRecoveryCheckSnoozedUntil(): Promise<string | undefined>
  setRecoveryCheckSnoozedUntil(isoTimestamp: string | undefined): Promise<void>
}
