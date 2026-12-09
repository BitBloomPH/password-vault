# Entry types: design (short)

Agreed 2026-12-09.

## Why

Every entry today is shaped like a website login (title, username, password,
URL, notes). Wi-Fi details, cards and plain passwords get forced into fields
that don't fit. The user picks a type when adding an entry, and the form and
card show fields that suit it.

## Goals / non-goals

- Goals: four types (Website login, Wi-Fi, Credit card, Personal password),
  each with its own form fields and card actions; old entries and old backups
  keep working as logins.
- Non-goals: custom/user-defined fields, more types, a type filter, autofill.
- Anti-goals: secrets shown by default; any change to the storage or backup
  format that breaks restore of existing backups.

## Fields (agreed with the user)

| Type | Fields | Hidden by default (Show/Copy) |
| --- | --- | --- |
| Website login | Name, username, password, URL, notes | password |
| Wi-Fi | Network name, password, security (WPA2/WPA3/WEP/None), notes | password |
| Credit card | Label, name on card, number, expiry, CVV, PIN, notes | number, CVV, PIN |
| Personal password | Name, password, notes | password |

The user chose to store CVV and PIN.

## Approaches

- **A. A separate shape per type (chosen by the user).** `VaultEntry` becomes a
  union tagged by `type`. Shared fields are `id`, `title`, `notes` and the dates.
  TypeScript narrows on `type`, so a login can't carry a CVV and the card can't
  offer "Open site" on Wi-Fi.
- B. One flat shape with every field plus a `type` tag. Smaller type change,
  but nothing stops stray fields from being saved, and every reader has to
  know which fields apply.
- C. Generic custom fields (label/value/hidden). Most flexible, but needs a
  field editor; more than was asked for.

## Design

- **Types** (`src/types/vault.ts`): `EntryType = 'login' | 'wifi' | 'card' |
  'personal'`. `VaultEntryInput` is the union of the four input shapes, and
  `VaultEntry` is input plus `id`, `createdAt`, `updatedAt`.
- **Title doubles as the first field.** Every type keeps `title` (used for
  sorting, search, delete confirm). Only its label changes: "Name" (login,
  personal), "Network name" (Wi-Fi), "Label" (card). Wi-Fi has no separate SSID
  field. *My call.*
- **Old data**: entry payloads carry no version number. In `listEntries`, a
  decrypted payload with no `type` is read as `'login'`. Storage format, backup
  format and metadata versions stay as they are; no migration step. Entries are
  re-saved with `type` only when the user edits them. *My call.*
- **Service** (`VaultService.saveEntry`): saves only the fields that belong to
  the input's type (built per type, not by spreading the input), so stray
  fields can't get into the payload. Tests cover each type's round trip,
  stray-field stripping, and a legacy payload with no `type` reading as a login.
- **Form** (`VaultEntryForm.vue`): when adding, a type picker at the top (four
  touch-friendly buttons). The type is fixed once saved, and editing shows the
  type without the picker, so switching can't silently drop fields. *My call.*
  Password generator and strength hint on every password field (login, Wi-Fi,
  personal). Card number, CVV and PIN are masked inputs with Show/Hide. The
  card fields use `inputmode="numeric"` and `autocomplete="off"`; expiry is a
  plain MM/YY text field.
- **Card** (`VaultEntryCard.vue`): shows the type next to the title. Each
  hidden field gets its own masked row with Show/Copy, and the copied value is
  cleared from the clipboard later, as today. Subtitle: login → username,
  Wi-Fi → security, card → masked number ending in the last four digits,
  personal → none. "Copy username"/"Open site" for logins only.
- **Search** (`VaultView.vue`): today it matches title, username and URL. It
  will also match the cardholder name and the Wi-Fi security type. It still
  never matches notes, passwords, card numbers, CVV or PIN. *My call.*

## Left to the builder

Exact Tailwind layout of the type picker and the card rows, within the existing
style; the type labels' icons, if any.
