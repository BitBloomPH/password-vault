# Local Password Vault

A free, offline password vault that runs in your browser and installs as an app on phones, tablets and computers. Open **[vault.bitbloomph.com](https://vault.bitbloomph.com/)**: there's nothing to download and no account.

Your vault is encrypted on your device and never leaves it, except as an encrypted backup file you export yourself. There is no server and no sync.

A [BitBloom Community](https://bitbloomph.com/community) project, maintained by BitBloomPH.

> **Not independently audited yet.** Don't make it the only place you keep critical passwords. See [SECURITY.md](SECURITY.md) and the [security self-review](docs/SECURITY_REVIEW.md).

## Features

- Unlock with one master password (12+ characters; common and leaked passwords are refused). It can suggest a passphrase.
- Store website logins, Wi-Fi, credit cards and personal passwords. Secrets stay hidden until you tap **Show**.
- Generate strong passwords and copy them. The clipboard is cleared after about 30 seconds.
- Auto-locks after 1, 5 or 15 minutes of inactivity.
- A recovery key and a printable emergency kit, in case you forget the master password.
- Encrypted backups you can restore on any device.
- Works offline once installed.

## Get started

1. Open [vault.bitbloomph.com](https://vault.bitbloomph.com/).
   - **iPhone/iPad:** in Safari, tap **Share → Add to Home Screen**.
   - **Android/computer:** use your browser's **Install app** option.
2. Open the installed app and create your vault there.
3. Save your recovery key, then **export a backup** right away and keep it off the device (for example in iCloud Drive or Google Drive).

## Important

- **Back up regularly.** Your backup file is the only copy outside the device. The app reminds you when it's out of date.
- **On iPhone, deleting the Home Screen icon deletes the vault**, and so does clearing Safari website data. A vault made in a Safari tab doesn't show up in the installed app.
- **Each device and browser has its own vault.** Nothing syncs; use a backup to move it.
- **Nobody can reset your password.** Without the master password or the recovery key, the vault can't be opened.

Full details on storage, backups, recovery and encryption: **[docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md)**.

## Development

Needs Node.js 20.19+ or 22.12+ and npm.

```bash
npm install
npm run dev          # dev server
npm run typecheck
npm test             # unit tests
npm run build        # production build (includes the service worker)
npm run preview      # serve the build locally
npm run test:e2e     # browser checks; needs Python 3 + Playwright, see e2e/README.md
```

No environment variables are needed. Never put secrets in `VITE_*` variables: they're built into the public JavaScript.

Deployment, code layout and the encryption model are in [docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md). To contribute, see [CONTRIBUTING.md](CONTRIBUTING.md). Repository settings for maintainers are in [docs/GITHUB_SECURITY_SETUP.md](docs/GITHUB_SECURITY_SETUP.md).

## License

Apache License 2.0. See [LICENSE](LICENSE).

- Passphrase word list (`src/services/crypto/effWordlist.ts`): the [EFF large wordlist](https://www.eff.org/dice), [CC BY 3.0 US](https://creativecommons.org/licenses/by/3.0/us/).
- Common-password list (`src/utils/commonPasswords.ts`): filtered from [SecLists](https://github.com/danielmiessler/SecLists) by Daniel Miessler, [MIT](https://github.com/danielmiessler/SecLists/blob/master/LICENSE).
