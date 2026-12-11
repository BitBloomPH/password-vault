import { beforeEach, describe, expect, it, vi } from 'vitest'
import { VaultService } from './VaultService'
import { InMemoryStorageAdapter } from '@/test/fakeStorageAdapter'
import { CURRENT_METADATA_VERSION } from './migrations'
import { cryptoService } from '@/services/crypto/CryptoService'
import type { CardInput, PersonalInput, VaultMetadata, WifiInput } from '@/types/vault'
import { bytesToBase64Url } from '@/utils/encoding'

const MASTER_PASSWORD = 'correct-horse-battery-staple-1'
const OTHER_PASSWORD = 'wrong-horse-battery-staple-2'
const ENTRY = { type: 'login' as const, title: 'Example', username: 'user', password: 's3cr3t-value', url: '', notes: '' }
const WIFI: WifiInput = { type: 'wifi', title: 'Home', password: 'wifi-pass', security: 'WPA3', notes: '' }
const CARD: CardInput = {
  type: 'card',
  title: 'Visa',
  cardholder: 'A Person',
  number: '4111111111111234',
  expiry: '01/30',
  // Not bare digits: the "not stored in plaintext" test below would match them by chance in random ids/ciphertext.
  cvv: 'cvv-123',
  pin: 'pin-9876',
  notes: '',
}
const PERSONAL: PersonalInput = { type: 'personal', title: 'Locker', password: 'locker-pass', notes: 'gym' }

describe('VaultService', () => {
  let storage: InMemoryStorageAdapter
  let vault: VaultService

  beforeEach(() => {
    storage = new InMemoryStorageAdapter()
    vault = new VaultService(storage)
  })

  it('round-trips a saved entry through encrypt/decrypt', async () => {
    await vault.setup(MASTER_PASSWORD)
    await vault.saveEntry(ENTRY)

    const entries = await vault.listEntries()
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ password: ENTRY.password })
  })

  it('rejects an incorrect master password', async () => {
    await vault.setup(MASTER_PASSWORD)
    vault.lock()

    await expect(vault.unlockWithMasterPassword(OTHER_PASSWORD)).rejects.toThrow('Incorrect master password.')
  })

  it('refuses to unlock a vault saved by a newer app version', async () => {
    const recoveryKey = await vault.setup(MASTER_PASSWORD)
    vault.lock()
    const metadata = await storage.getMetadata()
    await storage.setMetadata({ ...metadata!, version: (CURRENT_METADATA_VERSION + 1) as 2 })

    const newer = 'This vault was saved by a newer version of the app.'
    await expect(vault.unlockWithMasterPassword(MASTER_PASSWORD)).rejects.toThrow(newer)
    await expect(vault.unlockWithRecoveryKey(recoveryKey)).rejects.toThrow(newer)
    expect(vault.isUnlocked()).toBe(false)
  })

  it('unlocks with a valid recovery key', async () => {
    const recoveryKey = await vault.setup(MASTER_PASSWORD)
    vault.lock()

    await vault.unlockWithRecoveryKey(recoveryKey)
    expect(vault.isUnlocked()).toBe(true)
  })

  it('creates the vault with a recovery key generated before setup', async () => {
    const recoveryKey = vault.newRecoveryKey()
    expect(await storage.hasVault()).toBe(false)

    expect(await vault.setup(MASTER_PASSWORD, recoveryKey)).toBe(recoveryKey)
    vault.lock()
    await vault.unlockWithRecoveryKey(recoveryKey)
    expect(vault.isUnlocked()).toBe(true)
  })

  it('accepts a recovery key typed with spaces or line breaks, e.g. from the printed kit', async () => {
    const recoveryKey = await vault.setup(MASTER_PASSWORD)
    vault.lock()
    const grouped = recoveryKey.match(/.{1,4}/g)!.join(' ')

    await vault.unlockWithRecoveryKey(`${grouped.slice(0, 20)}\n${grouped.slice(20)}`)
    expect(vault.isUnlocked()).toBe(true)

    vault.lock()
    await vault.recoverAndResetMasterPassword(grouped, OTHER_PASSWORD)
    expect(vault.isUnlocked()).toBe(true)
  })

  it('generates a different recovery key each time', () => {
    expect(vault.newRecoveryKey()).not.toBe(vault.newRecoveryKey())
  })

  it('refuses a common leaked master password even if no screen loaded the list', async () => {
    await expect(vault.setup('ManchesterUnited2024')).rejects.toThrow('too common or easy to guess')
    expect(await storage.hasVault()).toBe(false)
  })

  it('refuses a common leaked password as the new master password', async () => {
    await vault.setup(MASTER_PASSWORD)
    await expect(vault.changeMasterPassword(MASTER_PASSWORD, 'liverpool2024!')).rejects.toThrow('too common or easy to guess')
    vault.lock()
    await expect(vault.unlockWithMasterPassword(MASTER_PASSWORD)).resolves.toBeUndefined()
  })

  it('refuses a malformed pre-generated recovery key and stores nothing', async () => {
    await expect(vault.setup(MASTER_PASSWORD, 'not-a-real-recovery-key')).rejects.toThrow('Invalid recovery key.')
    expect(await storage.hasVault()).toBe(false)
  })

  it('rejects an invalid recovery key', async () => {
    await vault.setup(MASTER_PASSWORD)
    vault.lock()

    await expect(vault.unlockWithRecoveryKey('not-a-real-recovery-key')).rejects.toThrow('Invalid recovery key.')
  })

  it('preserves vault data across a master password change', async () => {
    await vault.setup(MASTER_PASSWORD)
    await vault.saveEntry(ENTRY)
    await vault.changeMasterPassword(MASTER_PASSWORD, OTHER_PASSWORD)

    vault.lock()
    await vault.unlockWithMasterPassword(OTHER_PASSWORD)
    const entries = await vault.listEntries()
    expect(entries[0]).toMatchObject({ password: ENTRY.password })

    await expect(vault.unlockWithMasterPassword(MASTER_PASSWORD)).rejects.toThrow('Incorrect master password.')
  })

  it('refuses a password change with the wrong current password and changes nothing', async () => {
    await vault.setup(MASTER_PASSWORD)
    const before = structuredClone(await storage.getMetadata())

    await expect(
      vault.changeMasterPassword('not-the-current-password', OTHER_PASSWORD),
    ).rejects.toThrow('Incorrect master password.')
    expect(await storage.getMetadata()).toEqual(before)
  })

  it('keeps the recovery key working after a master password change', async () => {
    const recoveryKey = await vault.setup(MASTER_PASSWORD)
    await vault.saveEntry(ENTRY)
    await vault.changeMasterPassword(MASTER_PASSWORD, OTHER_PASSWORD)

    vault.lock()
    await vault.unlockWithRecoveryKey(recoveryKey)
    expect((await vault.listEntries())[0]).toMatchObject({ password: ENTRY.password })
  })

  it('stays unlocked after a master password change', async () => {
    await vault.setup(MASTER_PASSWORD)
    await vault.saveEntry(ENTRY)
    await vault.changeMasterPassword(MASTER_PASSWORD, OTHER_PASSWORD)

    expect(vault.isUnlocked()).toBe(true)
    expect(await vault.listEntries()).toHaveLength(1)
  })

  it('never persists the plaintext password in storage', async () => {
    await vault.setup(MASTER_PASSWORD)
    await vault.saveEntry(ENTRY)

    const [stored] = await storage.listEntries()
    expect(JSON.stringify(stored)).not.toContain(ENTRY.password)
  })

  describe('entry types', () => {
    beforeEach(async () => {
      await vault.setup(MASTER_PASSWORD)
    })

    it('round-trips each entry type', async () => {
      await vault.saveEntry(WIFI)
      await vault.saveEntry(CARD)
      await vault.saveEntry(PERSONAL)

      const entries = await vault.listEntries()
      expect(entries.find((e) => e.type === 'wifi')).toMatchObject(WIFI)
      expect(entries.find((e) => e.type === 'card')).toMatchObject(CARD)
      expect(entries.find((e) => e.type === 'personal')).toMatchObject(PERSONAL)
    })

    it('drops fields that do not belong to the type', async () => {
      await vault.saveEntry({ ...WIFI, cvv: '1' } as never)

      const [entry] = await vault.listEntries()
      expect(entry).not.toHaveProperty('cvv')
    })

    it('reads an entry saved before types existed as a login', async () => {
      const saved = await vault.saveEntry(ENTRY)
      // Pretend the stored payload is from an older app version, with no `type`.
      const { type: _type, ...legacy } = saved
      const spy = vi.spyOn(cryptoService, 'decryptJson').mockResolvedValueOnce(legacy)

      const [entry] = await vault.listEntries()
      spy.mockRestore()
      expect(entry.type).toBe('login')
      expect(entry).toMatchObject({ username: ENTRY.username, password: ENTRY.password })
    })

    it('refuses to save over an entry of a type from a newer app version', async () => {
      const saved = await vault.saveEntry(ENTRY)
      const before = JSON.stringify(await storage.listEntries())
      // Pretend the stored payload has a type this version doesn't know.
      const spy = vi
        .spyOn(cryptoService, 'decryptJson')
        .mockResolvedValueOnce({ ...saved, type: 'passport', passportNumber: 'X1' })

      await expect(vault.saveEntry({ ...ENTRY, title: 'Edited' }, saved.id)).rejects.toThrow(
        'This entry was saved by a newer version of the app.',
      )
      spy.mockRestore()
      expect(JSON.stringify(await storage.listEntries())).toBe(before)
    })

    it('never persists card secrets in plaintext', async () => {
      await vault.saveEntry(CARD)

      const stored = JSON.stringify(await storage.listEntries())
      for (const secret of [CARD.number, CARD.cvv, CARD.pin]) expect(stored).not.toContain(secret)
    })
  })

  it('clears decrypted state on lock', async () => {
    await vault.setup(MASTER_PASSWORD)
    await vault.saveEntry(ENTRY)

    vault.lock()

    expect(vault.isUnlocked()).toBe(false)
    await expect(vault.listEntries()).rejects.toThrow('Vault is locked.')
  })

  it('upgrades a stored v1 vault when it is unlocked, and saves the upgrade', async () => {
    await vault.setup(MASTER_PASSWORD)
    vault.lock()
    const { recoveryKeyVerifiedAt: _dropped, ...rest } = (await storage.getMetadata())!
    await storage.setMetadata({ ...rest, version: 1 } as unknown as VaultMetadata)

    await vault.unlockWithMasterPassword(MASTER_PASSWORD)
    const saved = await storage.getMetadata()
    expect(saved?.version).toBe(2)
    expect(saved?.recoveryKeyVerifiedAt).toBe(saved?.createdAt)
  })

  describe('recovery key check', () => {
    const DAY = 24 * 60 * 60 * 1000
    const inDays = (days: number) => new Date(Date.now() + days * DAY)

    it('counts setup as the first check, so nothing is due yet', async () => {
      await vault.setup(MASTER_PASSWORD)
      const status = await vault.recoveryCheckStatus()
      expect(Date.now() - Date.parse(status.verifiedAt)).toBeLessThan(60_000)
      expect(status.due).toBe(false)
    })

    it('is due 90 days after the last check', async () => {
      await vault.setup(MASTER_PASSWORD)
      expect((await vault.recoveryCheckStatus(inDays(89))).due).toBe(false)
      expect((await vault.recoveryCheckStatus(inDays(91))).due).toBe(true)
    })

    it('"remind me later" hides it for 7 days', async () => {
      await vault.setup(MASTER_PASSWORD)
      await vault.snoozeRecoveryCheck(inDays(91))
      expect((await vault.recoveryCheckStatus(inDays(97))).due).toBe(false)
      expect((await vault.recoveryCheckStatus(inDays(99))).due).toBe(true)
    })

    it('a correct key (pasted with stray spaces) resets the date and clears the snooze', async () => {
      const key = await vault.setup(MASTER_PASSWORD)
      await vault.snoozeRecoveryCheck(inDays(91))
      const before = (await storage.getMetadata())!.recoveryKeyVerifiedAt

      await new Promise((resolve) => setTimeout(resolve, 5))
      await vault.verifyRecoveryKey(`  ${key.slice(0, 10)}\n${key.slice(10)} `)

      const after = (await storage.getMetadata())!.recoveryKeyVerifiedAt
      expect(Date.parse(after)).toBeGreaterThan(Date.parse(before))
      expect(await storage.getRecoveryCheckSnoozedUntil()).toBeUndefined()
    })

    it('a wrong or malformed key is refused and changes nothing', async () => {
      await vault.setup(MASTER_PASSWORD)
      const before = structuredClone(await storage.getMetadata())
      const NOT_IT = 'That is not the recovery key for this vault.'

      await expect(vault.verifyRecoveryKey(vault.newRecoveryKey())).rejects.toThrow(NOT_IT)
      await expect(vault.verifyRecoveryKey('not-a-real-recovery-key')).rejects.toThrow(NOT_IT)
      expect(await storage.getMetadata()).toEqual(before)
    })
  })

  describe('new recovery key', () => {
    it('replaces the key: the new one opens the vault, the old one no longer does', async () => {
      const oldKey = await vault.setup(MASTER_PASSWORD)
      await vault.saveEntry(ENTRY)
      const newKey = vault.newRecoveryKey()

      await vault.replaceRecoveryKey(MASTER_PASSWORD, newKey)
      vault.lock()

      await expect(vault.unlockWithRecoveryKey(oldKey)).rejects.toThrow('Invalid recovery key.')
      await vault.unlockWithRecoveryKey(newKey)
      expect((await vault.listEntries())[0]).toMatchObject({ password: ENTRY.password })
    })

    it('keeps the master password working and counts as a key check', async () => {
      await vault.setup(MASTER_PASSWORD)
      await vault.snoozeRecoveryCheck(new Date(Date.now() + 91 * 24 * 60 * 60 * 1000))
      await vault.replaceRecoveryKey(MASTER_PASSWORD, vault.newRecoveryKey())

      const status = await vault.recoveryCheckStatus()
      expect(Date.now() - Date.parse(status.verifiedAt)).toBeLessThan(60_000)
      expect(await storage.getRecoveryCheckSnoozedUntil()).toBeUndefined()
      vault.lock()
      await vault.unlockWithMasterPassword(MASTER_PASSWORD)
    })

    it('needs the right master password and changes nothing otherwise', async () => {
      await vault.setup(MASTER_PASSWORD)
      const before = structuredClone(await storage.getMetadata())

      await expect(vault.replaceRecoveryKey(OTHER_PASSWORD, vault.newRecoveryKey())).rejects.toThrow(
        'Incorrect master password.',
      )
      expect(await storage.getMetadata()).toEqual(before)
    })

    it('refuses a malformed new key and changes nothing', async () => {
      await vault.setup(MASTER_PASSWORD)
      const before = structuredClone(await storage.getMetadata())

      await expect(vault.replaceRecoveryKey(MASTER_PASSWORD, 'not-a-real-recovery-key')).rejects.toThrow(
        'Invalid recovery key.',
      )
      expect(await storage.getMetadata()).toEqual(before)
    })
  })

  describe('auto-lock preference', () => {
    it('defaults to 5 minutes when never set', async () => {
      expect(await vault.getAutoLockMinutes()).toBe(5)
    })

    it('remembers a chosen value', async () => {
      await vault.setAutoLockMinutes(15)
      expect(await new VaultService(storage).getAutoLockMinutes()).toBe(15)
    })

    it('refuses a value that is not one of the choices', async () => {
      await expect(vault.setAutoLockMinutes(60 as 5)).rejects.toThrow('Unsupported auto-lock time.')
      expect(await vault.getAutoLockMinutes()).toBe(5)
    })

    it('ignores a damaged stored value and uses the default', async () => {
      await storage.setAutoLockMinutes(42)
      expect(await vault.getAutoLockMinutes()).toBe(5)
    })
  })

  describe('key derivation strength', () => {
    const OLD_ITERATIONS = 600_000

    it('creates new vaults with 1,000,000 iterations', async () => {
      await vault.setup(MASTER_PASSWORD)
      expect((await storage.getMetadata())!.kdf.iterations).toBe(1_000_000)
    })

    it('upgrades an older vault to the current iterations when unlocked with the master password', async () => {
      const recoveryKey = await vault.setup(MASTER_PASSWORD)
      await vault.saveEntry(ENTRY)
      // Rewrap the vault key under the old iteration count, as an older app version stored it.
      const before = (await storage.getMetadata())!
      const dekBytes = await cryptoService.decryptBytes(
        await cryptoService.recoveryKeyToAesKey(recoveryKey),
        before.recoveryWrappedDek,
        'local-password-vault:recovery-wrap:v1',
      )
      const salt = cryptoService.randomSalt()
      const oldKey = await cryptoService.deriveMasterKey(MASTER_PASSWORD, salt, OLD_ITERATIONS)
      await storage.setMetadata({
        ...before,
        kdf: { ...before.kdf, iterations: OLD_ITERATIONS, salt: bytesToBase64Url(salt) },
        masterWrappedDek: await cryptoService.encryptBytes(oldKey, dekBytes, 'local-password-vault:master-wrap:v1'),
      })
      vault.lock()

      await vault.unlockWithMasterPassword(MASTER_PASSWORD)

      const after = (await storage.getMetadata())!
      expect(after.kdf.iterations).toBe(1_000_000)
      expect(after.kdf.salt).not.toBe(bytesToBase64Url(salt))
      expect(after.recoveryWrappedDek).toEqual(before.recoveryWrappedDek)
      expect((await vault.listEntries())[0]).toMatchObject({ password: ENTRY.password })
      vault.lock()
      await vault.unlockWithMasterPassword(MASTER_PASSWORD)
      vault.lock()
      await vault.unlockWithRecoveryKey(recoveryKey)
    })

    it('leaves an older vault alone when the master password is wrong', async () => {
      await vault.setup(MASTER_PASSWORD)
      const metadata = (await storage.getMetadata())!
      vault.lock()

      await expect(vault.unlockWithMasterPassword(OTHER_PASSWORD)).rejects.toThrow('Incorrect master password.')
      expect(await storage.getMetadata()).toEqual(metadata)
    })

    it('pads entries so their encrypted size does not reveal their length', async () => {
      await vault.setup(MASTER_PASSWORD)
      await vault.saveEntry({ ...ENTRY, notes: '' })
      await vault.saveEntry({ ...ENTRY, title: 'Other', notes: 'a few words of notes' })

      const [first, second] = await storage.listEntries()
      expect(first.payload.ciphertext.length).toBe(second.payload.ciphertext.length)
    })
  })

  describe('master password policy', () => {
    const SHORT = 'Short-pw1!' // 10 characters
    const TOO_SHORT = 'Use a master password of at least 12 characters.'

    it('refuses to create a vault with a short master password', async () => {
      await expect(vault.setup(SHORT)).rejects.toThrow(TOO_SHORT)
      expect(await storage.hasVault()).toBe(false)
    })

    it('refuses a short new password during recovery and keeps the old one', async () => {
      const recoveryKey = await vault.setup(MASTER_PASSWORD)
      vault.lock()

      await expect(vault.recoverAndResetMasterPassword(recoveryKey, SHORT)).rejects.toThrow(TOO_SHORT)
      expect(vault.isUnlocked()).toBe(false)
      await vault.unlockWithMasterPassword(MASTER_PASSWORD)
    })

    it('refuses to create a vault with a common master password', async () => {
      await expect(vault.setup('Password1234')).rejects.toThrow('This password is too common or easy to guess.')
      expect(await storage.hasVault()).toBe(false)
    })

    it('refuses to change to a short master password', async () => {
      await vault.setup(MASTER_PASSWORD)

      await expect(vault.changeMasterPassword(MASTER_PASSWORD, SHORT)).rejects.toThrow(TOO_SHORT)
      vault.lock()
      await vault.unlockWithMasterPassword(MASTER_PASSWORD)
    })
  })
})
