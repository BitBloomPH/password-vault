# Local Password Vault

A free password vault that runs in any modern browser and installs as a web app (PWA) on phones, tablets and computers, built with Vue 3, TypeScript and Tailwind. There is nothing to download: open **[vault.bitbloomph.com](https://vault.bitbloomph.com/)**. There is no backend and no cloud sync: the vault is encrypted on the device and never leaves it except as an encrypted backup file you export yourself.

Local Password Vault is a [BitBloom Community](https://bitbloomph.com/community) project, maintained by BitBloomPH.

> **Security status:** This project has
> **not** undergone an independent security audit. Do not yet rely on it as
> the sole storage location for critical credentials. See
> [SECURITY.md](SECURITY.md) for the full threat model and how to report
> vulnerabilities, and the [security self-review](docs/SECURITY_REVIEW.md)
> for what has been checked so far.

## What it does

- **Unlock** with a master password: at least 12 characters, with no symbol or capital-letter rules, because length matters more. Common passwords and easy patterns are refused (`Summer2026!`, `P@ssw0rd1234`, keyboard rows, repeats, dates and phone numbers), and so are about 20,000 common leaked passwords, even with digits or symbols added at either end (`liverpool2024!`). Setup offers **Suggest a passphrase**: 4 random words such as `tidal-mango-orbit-fence`, easier to remember than random characters and much stronger than a password people pick themselves. The rules apply only to new master passwords; an existing one still unlocks.
- **Store four kinds of entry**: website logins (name, username, password, URL, notes), Wi-Fi (network name, password, security, notes), credit cards (label, name on card, number, expiry, CVV, PIN, notes) and personal passwords (name, password, notes). Passwords, card numbers, CVVs and PINs are masked until you tap Show. Entries saved before types existed open as website logins.
- **Generate passwords**: 12–64 characters (default 20), symbols on or off, no look-alike characters (0 O 1 l I). A short strength hint rates passwords you type yourself.
- **Copy** a password, username or card detail. The app tries to clear the clipboard about 30 seconds later (see [Clipboard](#clipboard)).
- **Auto-lock** after 1, 5 or 15 minutes without taps or typing (default 5). Time in another app counts.
- **Recovery key**: a second key, shown once at setup, that can unlock the vault and set a new master password.
- **Emergency kit**: a one-page sheet with the recovery key, a QR code and instructions, to print or save as an image.
- **Recovery key check**: every 90 days the app asks you to paste the key, to prove you still have it. You can also make a new key.
- **Encrypted backups**: export a `.pvault` file and restore it on this or another device.
- **Works offline** once installed. A banner offers new versions; the app never reloads under you.

## Using it

Open [vault.bitbloomph.com](https://vault.bitbloomph.com/) in a modern browser. It works in a normal tab, but installing it gives it its own icon and lets it work offline.

**On iPhone or iPad**

1. Open the site in Safari and tap **Share → Add to Home Screen**.
2. Open the app **from the Home Screen icon**, then create your vault there.
3. Export a backup straight away (**Export backup**) and save it to Files or another safe place.

**On Android or a computer**

1. Open the site and use your browser's **Install app** or **Add to Home screen** option.
2. Open the installed app, create your vault there, and export a backup straight away.

Each browser and device keeps its own separate vault. To use it somewhere else, export a backup and restore it there (see [Backups](#backups)).

### iOS storage: read this first

- **Safari and the installed app have separate storage.** A vault created in a Safari tab does not appear in the Home Screen app, and the reverse. Create the vault inside the installed app. When the site is opened in a browser tab on iPhone/iPad (Safari, or Chrome/Firefox, which use the same engine), a banner says so. A web page can't open the installed app or tell whether it's installed, so the banner points you to the icon. In a **Private** tab the vault is deleted when the tab closes; the banner covers this too, since Safari doesn't let a page tell private and normal tabs apart.
- **Deleting the Home Screen icon deletes the vault.** iOS gives the app no warning, so it can't stop this. So can clearing Safari website data, or iOS reclaiming storage on a full phone. The app asks iOS to keep its storage, but iOS does not promise to. **Settings → Storage** shows the answer; when iOS says no, the backup warning also mentions low-space clearing. Even "kept" storage is still deleted by removing the app or clearing website data.
- **Backups are the only copy outside the phone.** The vault page warns when no backup has been exported, the last one is 14 or more days old, or entries were added or edited since the last backup ("3 changes not in your backup"), with an **Export now** button. Deleted entries aren't counted.
- **Each browser and device has its own vault.** Nothing syncs. To use the vault on another browser, computer or phone, export a backup and restore it there; changes made in one place don't reach the other.
- **Setup asks about a backup first.** The first screen asks "Have you used this vault before?" and offers restore before creating a new, empty vault.

## Backups

- **Export** creates a dated file such as `local-vault-2026-12-06.pvault`. On iPhone it opens the share sheet (choose **Save to Files**); elsewhere it downloads. The file holds only encrypted data and wrapped keys. **Keep it off the phone**: in the share sheet choose **Save to Files → iCloud Drive** (or Google Drive, OneDrive or Dropbox if their app is installed), or move it to a computer: a copy saved only in **On My iPhone** is erased with the phone, and iPhone backups or moving to a new phone may not bring the vault itself across. On a new phone, install the app and choose **Yes, restore my backup** on the first screen.
- **Restore** is on the setup and unlock screens. It **replaces the whole vault** on this device. Before anything changes, the app:
  - checks the file's structure,
  - asks for the backup's master password or recovery key and proves it opens the backup,
  - checks the backup's encrypted manifest, which records the export time and the exact version of every entry, so a file with entries removed, added or swapped for older copies is refused,
  - decrypts every entry to make sure none is damaged.

  If any step fails, nothing on the device changes. The restore screen shows the backup's date, time and entry count, warns how many entries will be replaced, and offers to export the current vault first. A backup exported while the vault was locked (the "export the current vault first" button on the unlock screen) or by an older app version has no manifest. It still restores, but only after you tick a box confirming you exported it yourself, because the app can't check it for removed entries (and someone who changed the file could have removed the manifest).
- **Old backups keep the keys they were made with.** A backup opens with the master password that was current when it was exported, or the recovery key that was current then. After changing your master password or making a new recovery key, export a new backup.
- **Backups from a newer app version are refused.** Update the app, then restore. Older backups are upgraded automatically.

## Recovery

There is **no way into the vault without the master password or the recovery key**. Nobody, including the developer, can reset it. Losing both means losing the vault.

- **Recovery key.** Shown once at setup. You confirm you saved it by pasting it back before the vault is created. The app never stores it in readable form and cannot show it again.
- **Forgot the master password?** On the unlock screen choose **Recovery key**, enter the key, and pick a new master password. Spaces and line breaks in the key are ignored, so you can type it as printed.
- **Emergency kit.** Offered at setup, when you make a new key, and after a successful key check (the way to make one for an existing vault). **Print / Save as PDF** opens the print sheet. **Save as image** makes a PNG and opens the share sheet. An image saved to Photos may sync to iCloud. The kit never contains the master password.
- **Recovery key check.** 90 days after the key was last confirmed, a banner asks you to paste it. **Remind me later** waits 7 days. If you can't find the key, choose **Create new key**.
- **Create new key** (Settings → Recovery key). Needs the master password. The new key is shown, you paste it back, and only then does it replace the old key. The old key stops opening this vault; older backups still open with it.
- **Change master password** (Settings). Needs the current password. The recovery key does not change.

## Security behaviour

### Auto-lock

The vault locks after the chosen time without taps or typing, and the unlock screen says it locked automatically. Locking drops the vault key from memory. iOS pauses the app in the background, so the app compares clock times rather than counting down: when you come back after the time is up, it locks at once.

### Clipboard

Copied values are cleared about 30 seconds later, on a best-effort basis:

- On desktop browsers the clear happens on time.
- **On iPhone**, Safari only allows clipboard writes during a tap, so the clear happens on your **next tap in the app** after the 30 seconds, or when you lock.
- The app never reads the clipboard (on iPhone that shows a Paste prompt), so a pending clear can also remove something you copied in another app meanwhile.
- Until it is cleared, any app, clipboard history or Universal Clipboard (your other Apple devices) can read the value. See [SECURITY.md](SECURITY.md).

### Password strength hint

The hint (Weak / Fair / Strong) uses length and variety only. It cannot recognise common or reused passwords. Generated passwords rate as Strong.

### Updates

The app checks for a new version every hour and when it comes back to the foreground. A banner offers **Update now** or **Later**; the page never reloads on its own, so an unlocked vault and unsaved form stay as they are. The footer shows the version and build time.

## How it works

```text
HTTPS static host (e.g. Cloudflare Pages)
  └── HTML + JS + CSS + icons + service worker   (no vault data)

iPhone
  ├── Installed PWA
  ├── Web Crypto API
  └── IndexedDB
      ├── vault metadata (wrapped keys, KDF settings, non-secret dates)
      ├── AES-GCM encrypted entries
      └── non-secret settings (last backup, auto-lock time, reminder snooze)
```

No password, vault key or decrypted entry is sent to the host.

### Encryption model

```text
Master password ── PBKDF2-HMAC-SHA-256 (1,000,000 iterations, random salt) ──> master key
                                                                                 └── AES-GCM unwraps the DEK
Recovery key (256-bit random) ────────────────────────────────────────────────> recovery key
                                                                                 └── AES-GCM unwraps the same DEK
DEK (random 256-bit data-encryption key)
   └── AES-256-GCM encrypts each entry
```

- Changing the master password or making a new recovery key re-wraps the DEK. Entries are not re-encrypted.
- Vaults made with fewer PBKDF2 iterations (600,000 before v2 backups) are re-wrapped at 1,000,000 the next time they are unlocked with the master password. Backups exported earlier keep the old count.
- Each entry is padded to a multiple of 256 bytes before encryption, so its size doesn't reveal how long its contents are. Entries saved before this change are padded the next time they are edited.
- A backup file (format v2) holds the wrapped keys, each entry as id plus ciphertext (the dates are inside the ciphertext), and a manifest encrypted with the DEK listing the export time and each entry's id and IV.
- The master password and recovery key are never stored. The DEK lives only in memory while unlocked and cannot be exported.
- Vault metadata and backup files carry a format version. `src/services/vault/migrations.ts` upgrades older formats when they are read (metadata is at v2, which added the recovery key check date; backups are at v2, which added the manifest) and refuses newer ones.

### Why PBKDF2

PBKDF2 is built into Web Crypto, so there is no WASM cryptography dependency. For a production password manager, benchmark on your devices and consider Argon2id (a carefully audited WASM implementation) behind the existing crypto boundary, using the migration path above.

## Development

### Requirements

- Node.js 20.19+ or 22.12+ (Vite 8 requirement)
- npm
- For browser tests only: Python 3 with Playwright (`pip install playwright`, then `python -m playwright install chromium webkit`)

### Run it

```bash
npm install
npm run dev
```

The service worker (offline mode, update banner) only exists in a production build:

```bash
npm run build
npm run preview
```

No environment variables are needed. `.env.example` explains why: anything prefixed `VITE_` is built into the public JavaScript, so it must never hold a secret.

### Tests

```bash
npm run typecheck
npm test            # unit tests (Vitest): crypto, vault, backups, migrations, utilities
npm run build
```

CI runs these three (`.github/workflows/ci.yml`).

```bash
npm run test:e2e    # browser checks in Chromium and WebKit at iPhone size
```

The browser checks drive the real app with dummy data. They start their own servers on ports 5173 and 4173, which must be free. See [e2e/README.md](e2e/README.md). They do not replace testing on a real iPhone: the share sheet, the Files picker, printing and clipboard rules in the installed app can only be checked there.

### Testing on a phone

Web Crypto only works in a secure context: `https://` or `localhost`. Opening the dev server on a phone via your computer's LAN address (`http://192.168.x.x:5173`) fails because `crypto.subtle` is missing. Test on an HTTPS deployment, or use an HTTPS tunnel.

## Deployment

Deploy `dist/` to any HTTPS static host.

- **Serve from the domain root.** The manifest `scope`/`start_url` and the service worker fallback are `/`. Hosting under a subpath (e.g. `example.com/vault/`) breaks the installed app.
- **Security headers** are in `public/_headers`: CSP, HSTS, COOP, CORP, `nosniff`, `frame-ancestors 'none'`, and no caching of `sw.js`. This file format is understood by **Cloudflare Pages and Netlify only**. On other hosts, configure the same headers yourself or the app ships without them. The CSP allows `'unsafe-inline'` styles, which the Vue and Tailwind runtime needs.
- **Deep links** (`/vault`, `/unlock`) rely on `public/_redirects`, also Cloudflare/Netlify only. GitHub Pages ignores it, so reloading a deep link there gives a 404.
- **One address per vault.** Browsers keep a separate vault for each address, so a vault never follows the site to a new domain or a preview link (move it with a backup). Set the optional public build variable `VITE_HOME_ORIGIN` (e.g. `https://vault.example.com`) on the host for both production and preview builds. At any other address the app then shows a banner linking to the real one. Unset, no banner.

## Folder map

```text
.github/workflows/   CI: typecheck, unit tests, build
docs/                review and hardening plan, GitHub security settings
e2e/                 browser checks (Python Playwright) and their runner
public/              icons, _headers, _redirects
src/
├── components/
│   ├── layout/      app shell, update banner
│   ├── ui/          shared bits (status alerts)
│   └── vault/       entry card and form, settings forms, recovery key flows, emergency kit
├── composables/     auto-lock, clipboard clearing
├── router/
├── services/
│   ├── backup/      backup files: create, parse, deliver (share sheet / download)
│   ├── crypto/      Web Crypto wrappers, password generator
│   ├── storage/     StorageAdapter, IndexedDB implementation, persistence request
│   └── vault/       VaultService (all vault behaviour), format migrations
├── stores/          Pinia store used by the views
├── test/            in-memory StorageAdapter for unit tests
├── types/
├── utils/           small pure helpers (dates, strength hint, QR matrix, kit content, …)
└── views/           setup, unlock and vault pages
```

### Storage adapter

Views never touch IndexedDB. Vault and backup behaviour goes through `StorageAdapter`, so a native store can be added later without changing them:

```text
VaultService ──┐
               ├── StorageAdapter
BackupService ─┘      ├── IndexedDbStorage   ← iPhone PWA now
                      └── TauriStorage       ← possible later for Android/desktop
```

## Suggested next steps

1. Commission an independent security review before relying on the vault for critical credentials.
2. Move the KDF to Argon2id through the versioned migration path.
3. Consider a passkey (WebAuthn PRF) as an additional way to unwrap the DEK, never as a bypass.
4. Optional last-resort recovery: an opt-in password hint, or splitting the recovery key between trusted people (Shamir). See `docs/README_REVIEW_AND_PLAN.md`, Part C.
5. A fuller strength checker that recognises common passwords, if the download size is acceptable.

## Security scope

This is **not an audited password manager**. It is live and maintained, and has had a [security self-review](docs/SECURITY_REVIEW.md) against the OWASP ASVS checklist, but it has not yet had independent threat modelling, a platform-specific storage review or an independent security assessment. Until it has, don't describe it as audited or make it the only place you keep critical credentials.

See [SECURITY.md](SECURITY.md) for the threat model and how to report a vulnerability privately, and [docs/SECURITY_REVIEW.md](docs/SECURITY_REVIEW.md) for what the self-review checked, what it found and what was fixed.

## Built with

Vue 3, TypeScript, Tailwind CSS (Vite plugin), Vue Router, Pinia, Dexie (IndexedDB), `vite-plugin-pwa`, `qrcode-generator` (QR codes, offline), Vitest, and Playwright for browser checks.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, the branch/PR workflow, and coding expectations — including extra requirements for changes to cryptography, recovery, or storage.

If you maintain this repository on GitHub, see
[docs/GITHUB_SECURITY_SETUP.md](docs/GITHUB_SECURITY_SETUP.md) for repository
settings (branch protection, Dependabot, secret scanning, CodeQL, private
vulnerability reporting) that must be enabled outside of this repo's files.

## License

Apache License 2.0 — see [LICENSE](LICENSE).

The passphrase word list (`src/services/crypto/effWordlist.ts`) is the [EFF large wordlist](https://www.eff.org/dice) by the Electronic Frontier Foundation, licensed [CC BY 3.0 US](https://creativecommons.org/licenses/by/3.0/us/).

The common-password list (`src/utils/commonPasswords.ts`) is filtered from [SecLists](https://github.com/danielmiessler/SecLists) (`xato-net-10-million-passwords-100000.txt`) by Daniel Miessler, licensed [MIT](https://github.com/danielmiessler/SecLists/blob/master/LICENSE).
