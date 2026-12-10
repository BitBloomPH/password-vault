export interface EncryptedBlob {
  iv: string
  ciphertext: string
}

export interface KdfConfig {
  name: 'PBKDF2'
  hash: 'SHA-256'
  iterations: number
  salt: string
}

export interface VaultMetadata {
  id: 'primary'
  version: 2
  kdf: KdfConfig
  masterWrappedDek: EncryptedBlob
  recoveryWrappedDek: EncryptedBlob
  /** Non-secret: when the user last proved they have the recovery key (v2). */
  recoveryKeyVerifiedAt: string
  createdAt: string
  updatedAt: string
}

export type EntryType = 'login' | 'wifi' | 'card' | 'personal'
export type WifiSecurity = 'WPA2' | 'WPA3' | 'WEP' | 'None'

// Each entry type has its own fields. `title` is shared: it is the name shown
// on the card ("Network name" for Wi-Fi, "Label" for a card).
export interface LoginInput {
  type: 'login'
  title: string
  username: string
  password: string
  url: string
  notes: string
}

export interface WifiInput {
  type: 'wifi'
  title: string
  password: string
  security: WifiSecurity
  notes: string
}

export interface CardInput {
  type: 'card'
  title: string
  cardholder: string
  number: string
  expiry: string
  cvv: string
  pin: string
  notes: string
}

export interface PersonalInput {
  type: 'personal'
  title: string
  password: string
  notes: string
}

export type VaultEntryInput = LoginInput | WifiInput | CardInput | PersonalInput

export type VaultEntry = VaultEntryInput & {
  id: string
  createdAt: string
  updatedAt: string
  /** Set when the stored type is unknown (saved by a newer app); such entries can't be edited. Never stored. */
  unsupported?: true
}

export interface StoredVaultEntry {
  id: string
  payload: EncryptedBlob
  createdAt: string
  updatedAt: string
}

/** An entry in a backup file: no readable dates, they are restored from the encrypted payload (v2). */
export interface BackupEntry {
  id: string
  payload: EncryptedBlob
}

export interface VaultBackupFile {
  format: 'local-password-vault'
  version: 2
  exportedAt: string
  metadata: VaultMetadata
  entries: BackupEntry[]
  /**
   * Encrypted with the vault key: the export date and each entry's id and IV, so a restore can
   * tell if entries were removed, swapped or added (v2). Missing when exported while locked.
   */
  manifest?: EncryptedBlob
}
