# Entry Types Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entries get a type (Website login, Wi-Fi, Credit card, Personal password), each with its own fields in the form and card.

**Architecture:** `VaultEntry` becomes a union tagged by `type`. A small pure module `src/services/vault/entryTypes.ts` owns per-type field shaping (`toEntryFields`), reading legacy payloads (`readEntry`), and search text (`searchableText`). `VaultService` uses it on save and list. The form and card switch on `type`.

**Tech Stack:** Vue 3, TypeScript, Tailwind, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-entry-types-design.md`

## Global Constraints

- No change to `StoredVaultEntry`, backup format version (1) or metadata version (2); no migration step.
- A decrypted payload with no `type` reads as `'login'`.
- Secrets (password, card number, CVV, PIN) masked by default, with Show/Copy; copy goes through `copyAndClearLater`.
- Search never matches notes, password, card number, CVV or PIN.
- Never log entry contents (AGENTS.md).
- The user does all git work: no commit steps. At the end, list the changed files and give the commands.
- Short comments where the code isn't obvious; no extra abstractions (CLAUDE.md).

## Review Focus

1. Editing an old entry (no `type`) opens the login form with its fields filled, and saving writes `type: 'login'`. Covered by the `readEntry` test plus the Task 2 legacy test.
2. A payload holding stray fields from another type (`{ type: 'wifi', cvv: '1' }`) must not keep them on save. Covered by the `toEntryFields` test.
3. A card number typed with spaces shows its real last four digits in the subtitle (`'4111 1111 1111 1234'` → `•••• 1234`). Covered by the `cardLastFour` test.
4. A card entry with no number still saves. Only `title` is required for a card; for the other types, title and password are required. Enforced in the form's `submit`.
5. An unknown `type` from a newer app version must not crash the list. `readEntry` treats it as login and keeps the known login fields. Covered by a test.

---

### Task 1: Entry types and the per-type helpers

**Files:**
- Modify: `src/types/vault.ts` (`VaultEntry`, `VaultEntryInput`)
- Create: `src/services/vault/entryTypes.ts`
- Test: `src/services/vault/entryTypes.test.ts`

**Interfaces:**
- Produces (types, in `src/types/vault.ts`):
  - `type EntryType = 'login' | 'wifi' | 'card' | 'personal'`
  - `type WifiSecurity = 'WPA2' | 'WPA3' | 'WEP' | 'None'`
  - `LoginInput { type: 'login'; title; username; password; url; notes }`
  - `WifiInput { type: 'wifi'; title; password; security: WifiSecurity; notes }`
  - `CardInput { type: 'card'; title; cardholder; number; expiry; cvv; pin; notes }`
  - `PersonalInput { type: 'personal'; title; password; notes }`
  - `VaultEntryInput = LoginInput | WifiInput | CardInput | PersonalInput`
  - `VaultEntry = VaultEntryInput & { id: string; createdAt: string; updatedAt: string }`
  - all named fields are `string`
- Produces (functions, in `entryTypes.ts`):
  - `ENTRY_TYPE_LABELS: Record<EntryType, string>` = `{ login: 'Website login', wifi: 'Wi-Fi', card: 'Credit card', personal: 'Personal password' }`
  - `WIFI_SECURITY_CHOICES: WifiSecurity[]` = `['WPA2', 'WPA3', 'WEP', 'None']`
  - `toEntryFields(input: VaultEntryInput): VaultEntryInput`: copies only that type's fields, so stray keys are dropped. An unknown `security` value becomes `'WPA2'`.
  - `readEntry(raw: Record<string, unknown>): VaultEntry`: a missing or unknown `type` becomes `'login'`. Missing string fields become `''`. Keeps `id`/`createdAt`/`updatedAt`.
  - `searchableText(entry: VaultEntry): string[]`: title plus login username and url, card cardholder, wifi security.
  - `cardLastFour(number: string): string`: last 4 digits after removing non-digits, or `''` when there are fewer than 4.

- [ ] **Step 1: Write the failing tests** in `entryTypes.test.ts`:
  - `toEntryFields({ type: 'wifi', title: 'Home', password: 'p', security: 'WPA3', notes: '', cvv: '1' } as never)` equals `{ type: 'wifi', title: 'Home', password: 'p', security: 'WPA3', notes: '' }`
  - `toEntryFields({ type: 'wifi', ..., security: 'bogus' } as never).security === 'WPA2'`
  - `readEntry({ id: 'a', title: 'Old', username: 'u', password: 'p', url: 'https://x', notes: '', createdAt: 'c', updatedAt: 'u' })` has `type: 'login'` and the same fields
  - `readEntry({ id: 'a', type: 'future-thing', title: 'T', password: 'p', createdAt: 'c', updatedAt: 'u' })` has `type: 'login'`, `username: ''`, `url: ''`, `notes: ''`
  - `readEntry` of a card payload keeps `number`, `cvv`, `pin`
  - `searchableText` of a card with `number: '4111'`, `cvv: '123'`, `pin: '9999'`, `notes: 'secret'` contains neither `'4111'`, `'123'`, `'9999'` nor `'secret'`, and contains the cardholder
  - `searchableText` of a login with `password: 'pw'` does not contain `'pw'` and contains username and url
  - `cardLastFour('4111 1111 1111 1234') === '1234'`, `cardLastFour('12') === ''`, `cardLastFour('') === ''`

- [ ] **Step 2: Run them and confirm they fail.** Run: `npx vitest run src/services/vault/entryTypes.test.ts`. Expected: FAIL (module not found).

- [ ] **Step 3: Change the types in `src/types/vault.ts` and implement `entryTypes.ts`** using the signatures above.

- [ ] **Step 4: Run them and confirm they pass.** Run: `npx vitest run src/services/vault/entryTypes.test.ts`. Expected: all pass. `npm run typecheck` is expected to fail in the service/form/card/view until Tasks 2–5 are done.

### Task 2: VaultService saves and reads typed entries

**Files:**
- Modify: `src/services/vault/VaultService.ts` (`listEntries` ~215, `saveEntry` ~228)
- Test: `src/services/vault/VaultService.test.ts`

**Interfaces:**
- Consumes: `toEntryFields`, `readEntry` from Task 1.
- Produces: `saveEntry(input: VaultEntryInput, id?: string): Promise<VaultEntry>` and `listEntries(): Promise<VaultEntry[]>` (same signatures, typed entries).

- [ ] **Step 1: Update and add tests.** Add `type: 'login'` to the `ENTRY` constant (line 9). New tests:
  - `'round-trips each entry type'`: save one wifi, one card (with cvv `'123'`, pin `'9999'`) and one personal entry, then `listEntries()` returns each with its type and fields intact.
  - `'drops fields that do not belong to the type'`: `saveEntry({ ...wifiInput, cvv: '1' } as never)` and the listed entry has no `cvv` key.
  - `'reads an entry saved before types existed as a login'`: save a login, then `vi.spyOn(cryptoService, 'decryptJson').mockResolvedValueOnce({ id, title: 'Old', username: 'u', password: 'p', url: '', notes: '', createdAt, updatedAt })` (no `type`). Then `listEntries()[0].type === 'login'` and `username === 'u'`. Restore the spy afterwards.
  - `'never persists card secrets in plaintext'`: same pattern as the existing `'never persists the plaintext password in storage'` test, checking the stored JSON for the card number, CVV and PIN.

- [ ] **Step 2: Run them and confirm the new tests fail.** Run: `npx vitest run src/services/vault/VaultService.test.ts`

- [ ] **Step 3: Implement.** In `saveEntry`, build the entry from `toEntryFields(input)` instead of spreading `input`. In `listEntries`, decrypt as `Record<string, unknown>` and map through `readEntry` before sorting.

- [ ] **Step 4: Run them and confirm they pass.** Run: `npx vitest run src/services/vault`. Expected: all pass, including `restoreBackup.test.ts` and `migrations.test.ts` unchanged.

### Task 3: Entry form with a type picker

**Files:**
- Modify: `src/components/vault/VaultEntryForm.vue`

**Interfaces:**
- Consumes: `VaultEntryInput`, `EntryType`, `ENTRY_TYPE_LABELS`, `WIFI_SECURITY_CHOICES`.
- Produces: emits `save: [input: VaultEntryInput, id?: string]`, as it does today.

- [ ] **Step 1: Implement.**
  - State: `type = ref<EntryType>('login')` plus one flat `reactive` form holding every field (`title, username, password, url, security, cardholder, number, expiry, cvv, pin, notes`). The watcher on `props.entry` fills it from the entry (`'' ` for fields the type lacks) and sets `type` from `entry.type`.
  - Type picker: four buttons in a 2×2 grid, shown only when adding (`!entry`). When editing, show the type label as text. Default is `'login'`, so the existing E2E flows keep working.
  - Title label per type: login/personal → "Name", wifi → "Network name", card → "Label".
  - The password block (input, Show/Hide, strength, generator) shows for login, wifi and personal. Username and Website show for login only. Security is a `<select>` for wifi.
  - Card fields: "Name on card" (text); "Card number", "CVV" and "PIN" are `type=password` inputs with one shared Show/Hide toggle (`showCardSecrets`), `inputmode="numeric"`, `autocomplete="off"`; "Expiry (MM/YY)" is text with `inputmode="numeric"` and `autocomplete="off"`.
  - `submit()`: require `title`, and `password` too unless the type is card. Build the input for the current `type` with trimmed text fields, leaving password/number/cvv/pin untrimmed, and pass it through `toEntryFields` before emitting.
  - Submit button: "Save changes" when editing, "Add entry" when adding. Update `name='Add password'` to `name='Add entry'` in `e2e/change_password_flow.py:47`, `e2e/clipboard_flow.py:54` and `e2e/generator_flow.py:107`. The heading in `VaultView.vue` is handled in Task 5.
  - E2E selectors to keep working for the login form: the title input keeps the placeholder `e.g. GitHub`, and the password input stays the only `required` input without a placeholder (`form input[required]:not([placeholder])`). The `#entry-password` id stays.

- [ ] **Step 2: Verify.** Run: `npm run typecheck`. Expected: no errors in `VaultEntryForm.vue`. The card/view may still fail until Tasks 4–5.

### Task 4: Entry card per type

**Files:**
- Modify: `src/components/vault/VaultEntryCard.vue`

**Interfaces:**
- Consumes: `VaultEntry`, `ENTRY_TYPE_LABELS`, `cardLastFour`.

- [ ] **Step 1: Implement.**
  - Under the title: a small type label (`ENTRY_TYPE_LABELS[entry.type]`) and a subtitle: login → username, wifi → security, card → `•••• ${cardLastFour(number)}` when non-empty, personal → none.
  - Secret rows (masked by default, each with its own Show and Copy): login/wifi/personal → password; card → number, CVV, PIN, each row only when its value isn't empty. Track which are shown with a `revealed` set keyed by field name. Copy labels: `'password'`, `'card number'`, `'CVV'`, `'PIN'`.
  - Card: also a "Copy expiry" button when expiry is set (not secret, shown in plain text next to it is fine).
  - "Copy username" and "Open site" stay login-only (`entry.type === 'login' && ...`).

- [ ] **Step 2: Verify.** Run: `npm run typecheck`. Expected: no errors in `VaultEntryCard.vue`.

### Task 5: View wiring, search, and docs

**Files:**
- Modify: `src/views/VaultView.vue` (search at ~40, editor heading at ~313, empty-state copy at ~333)
- Modify: `docs/README_REVIEW_AND_PLAN.md` (the "Next update: entry types" note)
- Modify: `README.md` (only where it describes entries as passwords/logins only)

- [ ] **Step 1: Implement.**
  - `filteredEntries` uses `searchableText(entry).some(...)`.
  - Editor heading: "Edit entry" / "Add entry". Empty-state text: "Add your first entry. ..." (keep the rest).
  - In the plan doc, change the entry types note to done, pointing to the spec and plan.

- [ ] **Step 2: Full verification.** Run: `npm run typecheck` (no errors), `npm test` (all pass) and `npm run build` (succeeds).

- [ ] **Step 3: E2E.** Give the user the command `npm run test:e2e` with the expected output (all flows pass). Don't run it (CLAUDE.md: the user runs operational steps; with_server leaks on Windows).

- [ ] **Step 4: Hand over.** List the changed files and give the `git add` / `git commit` commands for the user to run.
