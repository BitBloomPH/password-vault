import type { EntryType, VaultEntry, VaultEntryInput, WifiSecurity } from '@/types/vault'

export const ENTRY_TYPE_LABELS: Record<EntryType, string> = {
  login: 'Website login',
  wifi: 'Wi-Fi',
  card: 'Credit card',
  personal: 'Personal password',
}

export const WIFI_SECURITY_CHOICES: WifiSecurity[] = ['WPA2', 'WPA3', 'WEP', 'None']

/**
 * Copies only the fields that belong to the input's type, so fields from
 * another type (e.g. a CVV on a Wi-Fi entry) never reach the encrypted payload.
 */
export function toEntryFields(input: VaultEntryInput): VaultEntryInput {
  switch (input.type) {
    case 'wifi':
      return {
        type: 'wifi',
        title: input.title,
        password: input.password,
        security: WIFI_SECURITY_CHOICES.includes(input.security) ? input.security : 'WPA2',
        notes: input.notes,
      }
    case 'card':
      return {
        type: 'card',
        title: input.title,
        cardholder: input.cardholder,
        number: input.number,
        expiry: input.expiry,
        cvv: input.cvv,
        pin: input.pin,
        notes: input.notes,
      }
    case 'personal':
      return { type: 'personal', title: input.title, password: input.password, notes: input.notes }
    default:
      return {
        type: 'login',
        title: input.title,
        username: input.username,
        password: input.password,
        url: input.url,
        notes: input.notes,
      }
  }
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '')
const KNOWN_TYPES = Object.keys(ENTRY_TYPE_LABELS)

/**
 * Turns a decrypted payload into a typed entry. Entries saved before types existed
 * have no `type` and read as website logins. An unknown type (from a newer app) is shown
 * as a login too, but marked `unsupported` so it can't be edited and lose its extra fields.
 */
export function readEntry(raw: Record<string, unknown>): VaultEntry {
  const unsupported = raw.type !== undefined && !KNOWN_TYPES.includes(raw.type as string)
  const type = (unsupported || raw.type === undefined ? 'login' : raw.type) as EntryType
  // Fill every field as a string; toEntryFields then keeps the ones this type uses.
  const fields = toEntryFields({
    type,
    title: text(raw.title),
    username: text(raw.username),
    password: text(raw.password),
    url: text(raw.url),
    security: text(raw.security),
    cardholder: text(raw.cardholder),
    number: text(raw.number),
    expiry: text(raw.expiry),
    cvv: text(raw.cvv),
    pin: text(raw.pin),
    notes: text(raw.notes),
  } as VaultEntryInput)
  const entry: VaultEntry = { ...fields, id: text(raw.id), createdAt: text(raw.createdAt), updatedAt: text(raw.updatedAt) }
  if (unsupported) entry.unsupported = true
  return entry
}

/** Values the search box matches. Never notes or secrets (password, card number, CVV, PIN). */
export function searchableText(entry: VaultEntry): string[] {
  switch (entry.type) {
    case 'login':
      return [entry.title, entry.username, entry.url]
    case 'wifi':
      return [entry.title, entry.security]
    case 'card':
      return [entry.title, entry.cardholder]
    default:
      return [entry.title]
  }
}

/** Last four digits of a card number, ignoring spaces; '' when there are fewer than four. */
export function cardLastFour(number: string): string {
  const digits = number.replace(/\D/g, '')
  return digits.length >= 4 ? digits.slice(-4) : ''
}
