# Security self-review

- **Date:** 11 December 2026
- **Last updated:** 11 December 2026 (findings 2, 3 and 4 fixed)
- **Version reviewed:** 0.1.0 (commit `b1fe0f8` on `main`)
- **Reviewed by:** BitBloomPH, with AI-assisted code review

## What this is, and what it isn't

This is a self-review: the maintainers checked the code against a published
checklist. It is **not an independent security audit**. A self-review catches
common, practical mistakes, but it can miss subtle flaws that an outside
specialist would find, because the reviewers are close to the code.

The checklist used is the [OWASP Application Security Verification Standard
(ASVS)](https://owasp.org/www-project-application-security-verification-standard/),
limited to the areas that apply to a browser-only vault with no server:
cryptography, data protection, handling of untrusted input (backup files),
browser security settings, and dependencies.

## Summary

The core design holds up. The vault uses standard, well-reviewed building
blocks (Web Crypto's AES-256-GCM and PBKDF2), keeps keys non-exportable, never
stores the master password or recovery key, and refuses tampered data. No
secrets are logged, sent over the network, or kept in `localStorage`.

The review found **no high-severity issues** in the code. The most important
risk is outside the code: whoever controls the repository or the hosting can
change the app that everyone runs. The review also found three smaller code
issues, all fixed since (see each finding below).

| # | Finding | Severity | Status |
|---|---|---|---|
| 1 | Anyone who can deploy the site can change the app | Medium | Accepted (single maintainer) |
| 2 | Backups without a manifest can have entries removed unnoticed | Low | Fixed |
| 3 | Spellcheck is not turned off on Notes, CVV and PIN | Low | Fixed |
| 4 | Master password check misses many common choices | Low | Fixed |
| 5–9 | Informational notes | Info | Accepted / for later |

## Findings

### 1. Anyone who can deploy the site can change the app (Medium)

The app is served from https://vault.bitbloomph.com/. Every device loads its
code from there, and installed copies offer each new version as an update. If
someone gained control of the GitHub repository or the hosting account, they
could publish a version that reads passwords at the next unlock. The content
security policy limits where the page can send data, but it can't stop the
site's own origin from receiving it.

This applies to every web-based password manager. It is not a bug in the code.

**Recommended:**
- Use two-factor authentication, ideally passkeys or hardware security keys,
  on the GitHub and Cloudflare accounts.
- Keep branch protection on `main` (see `docs/GITHUB_SECURITY_SETUP.md`) and
  deploy only from CI builds of `main`.
- Keep the number of people who can deploy as small as possible.

**Status:** accepted. The project has a single maintainer, so only one
person can deploy. Two-factor sign-in on that maintainer's accounts remains
the main protection.

### 2. Backups without a manifest can have entries removed unnoticed (Low)

Backups exported while the vault is unlocked carry an encrypted manifest, so a
restore refuses a file whose entries were removed, added or swapped for older
copies. Backups exported while locked (or by older versions) have no manifest,
and still restore with a small grey note.

Anyone who can edit a backup file, for example one stored in a cloud drive,
could delete the manifest and then remove entries or put back older copies of
them. They could not read anything: entries stay encrypted. The risk is losing
entries or quietly restoring an old password.

**Fixed:** a backup without a manifest now shows a warning, and Restore stays
disabled until the user ticks "I exported this backup myself and it hasn't
been out of my control". Covered by the browser check in
`e2e/restore_flow.py`.

**Where:** `src/components/vault/RestoreBackupButton.vue`,
`VaultService.restoreBackup`.

### 3. Spellcheck is not turned off on Notes, CVV and PIN (Low)

The password and card number fields set `spellcheck="false"`, but the Notes,
CVV and PIN fields don't. Some browser spellcheck features (for example
Chrome's Enhanced Spell Check or Microsoft Editor) and extensions such as
Grammarly send typed text to their servers. Notes often hold secrets such as
PINs, security answers or Wi-Fi details.

**Fixed:** the Notes textarea and the CVV and PIN inputs now set
`spellcheck="false"` and `autocorrect="off"`.

**Where:** `src/components/vault/VaultEntryForm.vue`.

### 4. Master password check misses many common choices (Low)

New master passwords must be at least 12 characters and are refused if they
are built only from about 60 very common words, keyboard rows, repeats or
dates. Many popular choices still pass, such as team names, song lyrics or
well-known phrases (for example `manchesterunited`).

This matters most for backup files: anyone who gets a copy can try guesses
offline, as fast as their hardware allows.

**Fixed:** new master passwords are also checked against about 20,000 common
leaked passwords (the 8+ character entries of SecLists' top 100,000), both as
typed and with digits and symbols at either end removed, so `liverpool2024!`
is refused. The list is loaded only on screens that set a master password, and
`VaultService` loads it before accepting one.

**Where:** `src/utils/masterPassword.ts`.

### 5. Key derivation could be memory-hard (Informational)

PBKDF2-HMAC-SHA-256 with 1,000,000 iterations is above OWASP's current
recommendation of 600,000. Argon2id would also resist guessing on graphics
cards, but browsers don't include it, so it needs an extra library. The
versioned key-derivation format already allows a later switch. Not planned for
now.

### 6. Entry dates are readable on the device (Informational)

On the device, each entry's created and updated dates are stored next to its
ciphertext, unencrypted. Someone with access to the browser's storage could see
when entries were added or changed, but not what they contain. Backup files
don't include these dates. Accepted.

### 7. Decrypted data stays in memory while unlocked (Informational)

While the vault is unlocked, decrypted entries are held as JavaScript strings,
which can't be wiped from memory on demand. Locking drops all references to
them and to the vault key, and auto-lock limits how long they stay. This is a
limit of all browser apps. Accepted.

### 8. The browser may offer to save the master password (Informational)

The unlock field uses `autocomplete="current-password"`, so browsers may offer
to save the master password in their own password manager (for example iCloud
Keychain or Google Password Manager), which syncs it to that provider. This is
the user's choice. Accepted.

### 9. Build-tool advisories (Informational)

`npm audit` reports 4 moderate advisories in `glob` and `minimatch`, which are
used only by build tools. The packages shipped to users have none
(`npm audit --omit=dev`: 0 vulnerabilities). Dependabot will pick up fixes.

## What passed

**Cryptography**
- All randomness comes from `crypto.getRandomValues` or `crypto.randomUUID`.
  The password generator avoids bias (rejection sampling).
- Entries are encrypted with AES-256-GCM, with a new random 96-bit IV every
  time.
- Each encryption is bound to its purpose and entry ID (additional
  authenticated data), so ciphertext can't be moved between entries or
  reused for something else.
- The vault key is random (256-bit), imported as non-extractable, and its raw
  bytes are wiped after import.
- The master password and recovery key are never stored. The recovery key is
  256 bits from a secure random source.
- Key-derivation settings are stored with the vault and upgraded at the next
  unlock when they change.
- Entries are padded to a multiple of 256 bytes, so their size doesn't reveal
  how long their contents are.

**Backups and untrusted input**
- Backup files are strictly checked before anything is decrypted, and
  key-derivation settings in a file are capped, so a crafted file can't freeze
  the device.
- A restore proves the password or recovery key and decrypts every entry
  before writing anything, then replaces the vault in a single transaction.
  On any failure, nothing changes.
- Backup files from newer versions are refused with a clear message.

**Data protection**
- Nothing secret is written to `localStorage`, `sessionStorage`, logs or the
  network. Storage holds only encrypted data and non-secret settings.
- The app makes no network requests and has no analytics or telemetry.
- Passwords, card numbers, CVVs and PINs are hidden until the user taps Show.
- Auto-lock counts time spent in other apps. Copied values are cleared after
  about 30 seconds on a best-effort basis (see the README for iPhone limits).

**Browser security settings** (checked on the live site, 11 December 2026)
- Content security policy: scripts only from the site itself, no plugins, no
  framing, and network connections only to the site itself.
- HTTPS enforced (HSTS), `nosniff`, `no-referrer`, and cross-origin isolation
  headers (COOP and CORP) are all sent.
- No `v-html`, `innerHTML`, `eval` or `new Function` in the app code.

**Dependencies and repository**
- Five runtime dependencies (Vue, Vue Router, Pinia, Dexie, qrcode-generator),
  none with known vulnerabilities.
- The lockfile is committed. CI runs with read-only permissions and pins
  GitHub Actions to exact commits. Dependabot checks weekly.

## Not covered

- How browsers and operating systems store IndexedDB data on disk.
- Timing and other side-channel attacks.
- The internals of Vue, Dexie and the browsers' Web Crypto implementations.
- The configuration of the GitHub and Cloudflare accounts.
- A malicious browser extension or compromised device (see the threat model in
  [SECURITY.md](../SECURITY.md)).
- A formal analysis of the cryptographic design, or a penetration test.

## Reporting a problem

If you find something this review missed, please report it privately as
described in [SECURITY.md](../SECURITY.md).
