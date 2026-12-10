# README review and hardening plan

Written 2026-09-22 from a review of `README.md` against the actual source,
config, CI, and hosting files. Load this file at the start of a session to
resume the work.

## Status: resume here (updated 2026-12-08)

**Entry types: done 2026-12-09, not committed yet.** Design:
`docs/superpowers/specs/2026-12-09-entry-types-design.md`. Plan:
`docs/superpowers/plans/2026-12-09-entry-types.md`. Open: run `npm run test:e2e`.
The original note is kept below for reference.

Not every saved item is a website login. The entry form needs types:

| Type | Likely fields (to confirm) |
| --- | --- |
| Website login (today's form) | Name, username, password, URL, notes |
| Wi-Fi | Network name (SSID), password, security type, notes |
| Credit card | Name on card, card number, expiry, CVV/CVC, PIN, notes |
| Personal password | Name, password, notes (no username/URL) |

Today every entry has the same fields (`VaultEntry` in `src/types/vault.ts`:
title, username, password, url, notes); they all live inside the encrypted
payload. To work out before building:
- Field list per type (above is a starting point, not agreed).
- Payload change: add a `type`; existing entries and old backups read as
  "Website login". Keep it versioned/migratable (AGENTS.md).
- Sensitive fields masked by default with Show/Copy: password, card number,
  CVV, PIN.
- Entry card actions per type ("Copy username"/"Open site" are login-only).
- Search across the new fields; maybe a type filter.
- Order per the workflow rule: types/service/tests first, then the form, then
  the card.

**Data-loss review complete (2026-12-09).** Open: set `VITE_HOME_ORIGIN`
on the host (item 7), run `npm run test:e2e`, and the on-device checks below. Started
2026-12-07: going through every way the local vault can be lost, one at a time.

| # | How local data is lost | Status |
| --- | --- | --- |
| — | Restore backup replaces the vault; deleting one entry | Intended (confirmed, export-first offered) |
| 1 | Removing the Home Screen icon (iOS runs no code, can't be warned) | Done: "N changes not in your backup" in the backup line (`countChangesSinceBackup` in `utils/backupAge.ts`); setup opens on "Have you used this vault before?" with restore first |
| 2 | Clearing Safari data (Clear History and Website Data / Website Data) | Done: same as 1 (no code runs). Backup warning is now an inline amber card naming both causes, with "Export now"; grey line when the backup is current |
| 3 | Safari tab instead of the app (separate storage, ~7-day eviction) | Done: `BrowserTabBanner.vue` via `utils/displayMode.ts` (iOS Safari tab only; can't detect install or open the app) |
| 4 | Private browsing | Done: no reliable detection (heuristics vary by iOS version), and the installed app never runs private. Safari tab banner now mentions Private tabs |
| 5 | Phone storage nearly full (iOS may evict; `persist()` already requested) | Done: store keeps the `persist()` answer (`storagePersistence`); Settings → Storage shows it (`describeStorageProtection` in `persistence.ts`); backup card adds a low-space sentence when not kept |
| 6 | Erasing the phone / new phone | Done: no code runs and iCloud/Quick Start may not carry web app data; restore-first setup covers the new phone. Gap was a backup saved in "On My iPhone" (erased too): export now shows a notice to keep the file off the phone (app can't see the folder picked) |
| 7 | Different web address (looks empty, not deleted) | Done: optional public `VITE_HOME_ORIGIN`; at any other origin `OtherAddressBanner.vue` (via `utils/homeOrigin.ts`) says the vault is separate and links home. Needs the variable set on the host (production + preview) |
| 8 | Different browser or device (looks empty, not deleted) | Done: covered by restore-first setup (its text now names "a different browser or computer"); tab banner says "browser tab", since Chrome/Firefox on iPhone use WebKit too |

Also fixed 2026-12-07: unlayered `button { font: inherit }` in `style.css`
overrode Tailwind `text-*` on all buttons (moved to `@layer base`; inputs stay
16px so iOS doesn't zoom). Buttons now show their intended sizes app-wide.
E2E scripts click "Create a new vault" after opening `/setup`; not yet run
after this change (`npm run test:e2e`).

Earlier: all planned code, tests and README work is done, including the
backup/restore test review. Open: the on-device checks below, and the optional
items in the README's "Suggested next steps" (security review, Argon2id,
passkey, Part C).
Phase 1 (README) last, so it describes the finished behaviour.

**Done** (unit tests + Playwright checks in Chromium and WebKit, dummy data):

| Item | Summary |
| --- | --- |
| 2.1 | `BackupService` takes a `StorageAdapter`. |
| 2.2 | `parseBackup` strictly validates; `VaultService.restoreBackup(backup, secret)` proves the master password or recovery key and decrypts every entry before replacing anything. Restore UI shows backup date/entry count, replace warning, "export current vault first". |
| 2.3 | `services/vault/migrations.ts`: per-version step maps for metadata and backup files (empty while v1 is current). Run in `parseBackup` before the structure check, and in `VaultService` when metadata is read (upgrade saved once; a newer vault is refused at unlock). |
| 2.4 | Export uses the share sheet on touch devices (`deliverBackupFile.ts`), download elsewhere; dismissing is not an error and is not recorded as a backup. Restore file picker has no `accept` filter (iOS greys out `.pvault`). |
| 2.5 | Service worker in prompt mode; `UpdateBanner.vue` ("Update now" / "Later", hidden on `/setup`), hourly + on-resume update check; version and build time in footer. |
| 2.6 | 12-character minimum, no composition rules, enforced in `VaultService` via `utils/masterPassword.ts`. |
| 3 | Change master password: Settings card in `VaultView.vue` (`ChangeMasterPasswordForm.vue`); service derives the current key once and shares a re-wrap helper with recovery reset; wrong current password changes nothing. |
| 3 | Auto-lock: one "Auto-lock after" setting (1/5/15 min, default 5) covering idle and background time; clock comparison every 15 s and on return to the foreground (`utils/autoLock.ts`, `composables/useAutoLock.ts`); unlock screen explains an automatic lock. |
| 3 | Periodic recovery key check + new recovery key: metadata v2 adds `recoveryKeyVerifiedAt` (first real migration; v1 vaults and backups count from `createdAt`). Reminder banner after 90 days, "Remind me later" = 7 days (device-only setting). "Create new key" in Settings: shown, pasted back, master password, then the DEK is re-wrapped; old key stops working, older backups keep it. |
| 3 | Clipboard clear: copies are cleared ~30 s later (`utils/clipboardCleaner.ts`, `composables/useClipboardClear.ts`). iOS refuses writes outside a tap, so a refused clear stays pending and runs on the next tap/keypress or return to the app; Lock clears at once. Never reads the clipboard. |
| — | Password generator (from the README's own next steps): Generate on the entry form, 12–64 characters (default 20), Symbols on/off, no look-alike characters, at least one of each kind; unbiased `crypto.getRandomValues` picks (`services/crypto/passwordGenerator.ts`). Simple strength hint for typed passwords from length and variety (`utils/passwordStrength.ts`). Password field gets Show/Hide. |
| C1 | Emergency kit: one page with the key (grouped in 4s), a QR code (`qrcode-generator` 2.0.4, pinned) and instructions. "Print / Save as PDF" (print-only sheet) and "Save as image" (PNG via the share sheet). Offered at setup step 2, in "Create new key", and after a successful "Check key" (the way to make one for an existing vault). Recovery keys now ignore all whitespace, so the grouped key works. |
| 3 | Recovery key confirmation: 3-step setup; vault created only after the key is pasted back; clipboard cleared before the paste step. |

**Bugs found and fixed along the way:** restore failed with `DataCloneError`
(Vue reactive proxy passed to IndexedDB; the fake adapter now structured-clones
like IndexedDB); setup tap swallowed by a layout shift when a stale error
cleared on blur (errors now re-check on input).

**Awaiting on-device check in production (iPhone, installed app):**
1. Export opens the share sheet → Save to Files; "Last backup: today" appears.
   Dismissing shows no error. If Export does nothing, Safari may have blocked
   the share call (it runs after an async IndexedDB read).
2. Import can select the saved `.pvault` in Files; restore works.
3. Setup step 3: check whether Paste still offers the key (iOS may refuse to
   clear the clipboard; the flow still works).
4. After a deploy, reopening the app shows the update banner; "Update now"
   changes the footer build time.
5. Emergency kit in the installed app: "Print / Save as PDF" opens the print
   sheet (if it does nothing, standalone mode blocks window.print());
   "Save as image" opens the share sheet; the iPhone camera reads the QR code.
6. Auto-lock after time in the background; clipboard cleared on the next tap
   after ~30 s; recovery key reminder and "Create new key".
7. Safari tab banner shows in a Safari tab and not in the Home Screen app.
8. Button text sizes look right after the `style.css` layer fix.
9. Settings → Storage in the installed app: note whether iOS says "Kept by
   this browser" or "May be cleared…".
10. With `VITE_HOME_ORIGIN` set on the host: no banner at the real address;
    a preview deployment shows "This isn't the vault's usual address".

**Decisions:** single user; device testing happens in production, so item 2.7
(HTTPS dev script) is dropped. Master password policy settled (2.6).

**README coverage (done 2026-12-07; kept as a checklist for future edits):** change master password in
Settings (old backups still open with the old password or the recovery key),
auto-lock (1/5/15 min, counts background time), recovery key reminder every
90 days and "Create new key" (export a new backup afterwards; older backups
keep the old key), clipboard cleared ~30 s after copy (best effort on iPhone), password generator
and strength hint (length and variety only, it can't spot common passwords),
emergency kit (print or image; where it is offered; spaces in the key are ignored),
12-char policy, 3-step setup
with key confirmation, restore flow (secret checked first, nothing changes on
failure), share-sheet export, update banner and footer version.

**Testing notes:** unit tests: `npm test`. Browser checks (Python Playwright;
setup, restore, share/export, update on a production build): `npm run test:e2e`,
see `e2e/README.md`. The runner manages its own servers; ports 5173 and 4173
must be free.

---

Original suggested order: Phase 1 first, then Phase 2 items 1, 2 and 5, then the
emergency kit and setup confirmation from Phase 3 / Part C, since those
directly attack data loss.

---

## Part A: Findings from the README review

### A1. Claims that are out of date

- **Tests already exist.** Hardening step 7 in the README asks to add tests for
  crypto round-trips, wrong-password failures and lock behaviour.
  `src/services/crypto/CryptoService.test.ts` and
  `src/services/vault/VaultService.test.ts` already cover those. Only backup
  restore and migration tests are missing. Narrow the item and add "Tests" to
  the Included list.
- **Security headers already exist.** Step 4 asks to add CSP and headers, but
  `public/_headers` already ships a full set (CSP, HSTS, COOP, CORP, nosniff,
  frame-ancestors none, no-cache on `sw.js`). Document it instead, and note the
  file is Cloudflare Pages / Netlify format only. Other hosts need equivalent
  config or ship with no headers at all. CSP uses `style-src 'unsafe-inline'`
  (needed by Tailwind/Vue runtime styles); worth a one-line note.
- **Master password change is half done.** Step 2 says to add it, but
  `VaultService.changeMasterPassword` exists and is tested. Only the UI is
  missing. Say that precisely.
- **Folder map is incomplete.** It omits the two test files, `src/test/`
  (fake storage adapter), `docs/`, and `public/` (headers, redirects, icons).
- **Backup bypasses the storage boundary.** `src/services/backup/BackupService.ts`
  imports `indexedDbStorage` directly rather than taking a `StorageAdapter`.
  That undercuts the "add Tauri later" claim, and the Storage adapter diagram
  in the README should show BackupService too.

### A2. Overlooked edge cases worth documenting

- **Safari and the installed PWA have separate storage on iOS.** A vault
  created in a Safari tab will not appear after Add to Home Screen, and
  deleting the Home Screen icon deletes the vault. Tell users to create the
  vault inside the installed app and export a backup first.
- **Export may not work inside the installed PWA on iOS.** Downloads from
  standalone mode via an anchor `download` attribute have been unreliable
  across iOS versions. README calls backup a required feature, so flag that
  this needs verifying on real devices; consider `navigator.share` with a
  File as the primary path.
- **Old backups need the old master password.** A backup carries the wrapped
  keys as they were at export time. After a password change or recovery reset,
  older `.pvault` files still open with the previous password. The recovery
  key keeps working (it is not rotated). Users will not expect this.
- **Import replaces the vault without checking it decrypts.** A well-formed
  backup with a different key wipes the current vault and locks the user out.
  The service also rejects newer format versions with a generic "not
  supported" message. Both deserve a README warning and a code fix.
- **Losing both secrets means permanent loss.** README never states there is
  no reset path without the master password or recovery key, that the
  recovery key is shown exactly once, and that it cannot yet be rotated or
  re-displayed. (Accepted as the current goal; see Part C for opt-in last
  resorts.)
- **Web Crypto needs a secure context.** Testing on a real iPhone via a LAN IP
  over plain HTTP fails: `crypto.subtle` and `crypto.randomUUID` are
  undefined. Document an HTTPS dev setup or a tunnel.
- **Must be served from the domain root.** Manifest `scope`, `start_url` and
  Workbox `navigateFallback` are hardcoded to `/`. Hosting under a subpath
  breaks the PWA. GitHub Pages ignores `_redirects`, so deep links to
  `/vault` 404.
- **Auto-update reloads the page.** `registerType: 'autoUpdate'` reloads open
  tabs when a new build deploys. An unlocked vault locks and any unsaved form
  input is lost.
- **Clipboard exposure.** Copying passwords and the recovery key puts them on
  the clipboard, which iOS Universal Clipboard can sync to other Apple
  devices. SECURITY.md mentions clipboard inspection; README does not.

### A3. Minor

- **Master password policy is undocumented and in flux.** The uncommitted
  change in `src/views/SetupView.vue` lowers the minimum from 12 to 8
  characters and adds composition rules (upper/lower/digit/symbol). Current
  NIST SP 800-63B guidance favours length over composition. Recommendation:
  keep 12, drop the character-class rules. Either way, document it.
- **Service worker only exists in a production build.** Offline behaviour can
  only be tested via `npm run build` + `npm run preview`.
- **`.env.example` is not mentioned** even though it carries the `VITE_*`
  secrets warning that AGENTS.md and SECURITY.md rely on.
- **No lock on background or inactivity.** The vault stays unlocked in memory
  until the user locks it or iOS discards the page. State this in Security
  scope until auto-lock ships.

---

## Part B: Fix plan

### Phase 1: README-only corrections (no code, one PR)

*(Done 2026-12-06: README rewritten to describe the finished behaviour.)*

- [x] Rewrite "Suggested next hardening steps": drop the CSP item and point at
      `public/_headers`; narrow the tests item to backup restore and
      migrations; reword the password-change item to "expose the existing
      service method in the UI".
- [x] Add a **Backups** section: import replaces the whole vault; an old backup
      opens with the master password current at export time; the recovery key
      always works; backups from a newer app version are rejected.
- [x] Add an **iOS storage** section: separate storage for Safari tab vs
      installed app; deleting the icon deletes the vault; create the vault in
      the installed app and export immediately.
- [x] Add a **Recovery** section: no reset path without master password or
      recovery key; key shown once; a new key can be made in Settings with
      the master password. Placeholder for the
      last-resort options in Part C once built.
- [x] Add **Local development on a device**: Web Crypto needs HTTPS or
      localhost; service worker only in production build.
- [x] Add **hosting constraints**: root path only; headers file is
      Cloudflare/Netlify format; GitHub Pages 404s deep links.
- [x] Fix the folder map; add BackupService to the storage-adapter diagram;
      mention `.env.example`; state the master password policy once Phase 2
      item 6 is decided.
- [x] Add a clipboard note mirroring the SECURITY.md threat model entry.
- [x] Add "Tests" to the Included list.

### Phase 2: Low-risk code fixes, each with tests

1. [x] **Route BackupService through the adapter.**
       Give `BackupService` a constructor that takes a `StorageAdapter`,
       mirroring `VaultService`; export a singleton bound to `indexedDbStorage`.
       Lets backup tests use `src/test/fakeStorageAdapter.ts`.

2. [x] **Pre-flight the import before replacing anything.**
       Move restore into `VaultService.restoreBackup(backup, secret)` where
       `secret` is either a master password or a recovery key. BackupService
       only parses/serialises. Steps:
       - strict schema check of `metadata` and every entry
         (`id`, `payload.iv`, `payload.ciphertext`, timestamps);
       - reject `version` above `CURRENT_BACKUP_VERSION` with "created by a
         newer version of the app";
       - attempt to unwrap the DEK from the backup's own `metadata` with the
         supplied secret; on failure, "wrong password/recovery key for this
         backup", storage untouched;
       - only then call `storage.replaceFromBackup`.
       UI: show current entry count, warn it will be replaced, offer to export
       first. Tests: wrong key leaves storage untouched; newer version
       rejected; valid backup round-trips; malformed entry rejected.

3. [x] **Add a version migration hook.** *(Done 2026-12-06:
       `services/vault/migrations.ts`. Stored metadata is migrated when
       `VaultService` reads it rather than in the store's bootstrap, so a
       "newer version" error shows on the unlock screen.)* A map from version number to a
       migrate function for both `VaultMetadata` and `VaultBackupFile`, run at
       bootstrap and on import. v1 is identity today; the structure exists for
       the KDF change later. Test: unknown/newer version rejected, v1 passes
       through.

4. [ ] **Fix export on iOS.** *(Implemented 2026-11-22 in
       `services/backup/deliverBackupFile.ts`; awaiting on-device check in production.)* Try `navigator.canShare({ files })` and use
       `navigator.share({ files: [new File(...)] })`; fall back to the anchor
       download. Verify on a real device in standalone mode.

5. [x] **Switch the service worker to prompt mode.** *(Done 2026-11-22:
       `components/layout/UpdateBanner.vue`, hourly + on-resume update check,
       version/build time in the footer.)* Set `registerType` to
       `'prompt'` in `vite.config.ts`; show an "Update available" banner via
       the `virtual:pwa-register/vue` helper (`useRegisterSW`). Never reload
       underneath the user.

6. [x] **Settle the master password policy (needs a decision).**
       Decided 2026-11-22: 12-character minimum, no composition rules, enforced
       in `VaultService` (setup, recovery reset, change) via `utils/masterPassword.ts`.
       Recommendation: 12-char minimum, no composition rules. The uncommitted
       SetupView diff currently does 8 chars + composition. Decide, adjust
       the diff, commit, and document in README.

7. [-] **Dropped:** device testing happens on the production deployment instead.
       ~~**HTTPS dev script.**~~ Add `@vitejs/plugin-basic-ssl` as a devDependency
       behind a `dev:https` script (`vite --host` with the plugin gated by an
       env flag) so the app can be tested on a phone over LAN.

### Phase 3: Feature work

- [x] **Change master password UI.** *(Done 2026-12-06: Settings card in
      `VaultView.vue` with `components/vault/ChangeMasterPasswordForm.vue`;
      browser check `e2e/change_password_flow.py`.)* Settings sheet in `VaultView.vue` calling
      `vaultService.changeMasterPassword`. While there, remove the redundant
      second key derivation and the `void dek` in that method.
- [x] **Recovery key confirmation at setup.** *(Done 2026-11-22: 3-step setup; the
      vault is only created after the key is pasted back.)* Require the user to paste the
      key back before continuing. Cheapest single change that reduces loss.
- [x] **Periodic recovery key check.** *(Done 2026-12-06, together with
      "Create a new recovery key", so a lost key can be fixed rather than
      only reported. Browser check `e2e/recovery_key_flow.py`.)* Store non-secret
      `recoveryKeyVerifiedAt` in metadata (optional field, or bump metadata to
      v2 via the migration hook). Prompt every ~90 days to paste the key;
      verify by unwrapping `recoveryWrappedDek`.
- [x] **Auto-lock.** *(Done 2026-12-06. Decided: one setting, not two. Time in
      the background counts as inactivity, so a single "Auto-lock after"
      choice covers both. Browser check `e2e/auto_lock_flow.py`.)* Lock on
      `visibilitychange` to hidden after a short grace period, plus an
      inactivity timer. Both configurable as non-secret preferences.
- [x] **Clipboard clear.** *(Done 2026-12-06. On iPhone the clear happens on
      the next tap in the app; SECURITY.md documents the limits. Browser
      check `e2e/clipboard_flow.py`.)* Attempt to overwrite the clipboard ~30 s after copy.
      iOS may block writes without a gesture; document as best effort.
- [x] **Backup/restore and migration tests** (partly covered by Phase 2 items
      2 and 3). *(Done: reviewed; added tests for restoring over an existing
      vault, an empty vault, a full file round trip on a second device, a v1
      backup restored and stored upgraded, old backups keeping their original
      password and recovery key, and more `parseBackup` structure checks.
      Mutation-checked.)*
- [x] **Backup hardening for cloud storage.** *(Done 2026-12-10: PBKDF2 raised
      to 1,000,000 iterations, older vaults re-wrapped on the next master-password
      unlock; backup format v2 with an encrypted manifest (export time + each
      entry's id and IV) that refuses removed, added or rolled-back entries;
      readable entry dates dropped from backups; entries padded to 256-byte
      blocks; restore screen shows export time and notes backups without a
      manifest. Tests cover every entry type staying out of plaintext and
      tampered key copies. Open: time unlock on the iPhone at 1M iterations.)*
- [x] **Master password rules.** *(Decided 2026-12-10: A + B. A: keep 12
      characters, refuse common words (incl. letter swaps and added years),
      repeats, keyboard/alphabet runs and no-letter passwords; existing
      passwords still unlock. B: "Suggest a passphrase" (4 EFF words) on setup.
      Done: rules, generator, and the button on setup, change master password
      and recovery reset. Entry passwords are not checked, only hinted.)*

---

## Part C: Last resort when both secrets are lost

Current goal: losing both the master password and the recovery key is
permanent loss. That stays true. Any last resort must be **set up before the
loss**; after the fact there is nothing to do without breaking the encryption
model, and AGENTS.md forbids a backdoor. All options below add another way to
reach the *same DEK*, so they stay inside the rules ("recovery must work by
unlocking/re-wrapping the DEK").

1. *(Done 2026-12-06.)* **Emergency kit at setup (do first).** Generate a printable page with the
   recovery key as text and as a QR code, the vault creation date, and
   instructions. Encourage printing or saving to Files. No crypto changes,
   low effort (1Password does this). Make it a setup step, not an
   afterthought. QR generation can be a small dependency-free encoder or a
   vetted tiny library; no network.

2. **Optional password hint.** User-written hint stored as plaintext
   metadata, shown on the unlock screen. Reject hints containing the password
   or long substrings of it. Cheap and common, but weak; optional and off by
   default.

3. **Split the recovery key across trusted people.** Shamir secret sharing
   over GF(256): split into e.g. 3 shares, any 2 rebuild the key. Shares are
   short strings / QR codes given to family or kept in different places. No
   single holder can open the vault. Roughly 150 lines, fully testable, but it
   is real cryptographic code: needs careful implementation, tests against
   known vectors, and review before shipping. Reconstruction feeds straight
   into `unlockWithRecoveryKey`, so nothing else changes.

4. **Passkey wrapper (later).** A third wrapper of the DEK under a key from
   the WebAuthn PRF extension, backed by an iCloud Keychain-synced passkey.
   Doubles as convenience unlock and as recovery on a replacement device.
   Safari support is recent and uneven; schedule after the KDF/Argon2id
   migration. Must remain an additional wrapper, never a bypass.

**Avoid:** server-side escrow of any key, security questions, a developer-held
master key. Each turns the vault into something an attacker can open without
the user.

---

## Quick reference: files touched per phase

| Phase | Files |
| --- | --- |
| 1 | `README.md` |
| 2.1 | `src/services/backup/BackupService.ts`, new `BackupService.test.ts` |
| 2.2 | `VaultService.ts`, `BackupService.ts`, `src/stores/vault.ts`, `UnlockView.vue`, tests |
| 2.3 | `src/types/vault.ts`, new `src/services/vault/migrations.ts`, tests |
| 2.4 | `BackupService.ts` |
| 2.5 | `vite.config.ts`, `App.vue` or `AppShell.vue` |
| 2.6 | `SetupView.vue` (uncommitted diff), `README.md` |
| 2.7 | `package.json`, `vite.config.ts`, `README.md` |
| 3 | `VaultView.vue`, `SetupView.vue`, `UnlockView.vue`, `VaultService.ts`, `types/vault.ts`, stores |
