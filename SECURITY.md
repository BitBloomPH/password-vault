# Security policy

## Project status

**This project has not undergone an independent security audit.** It is live
at https://vault.bitbloomph.com/ and maintained by BitBloomPH as a free
community project. Until it has been independently audited, do not make it
the only place you keep critical credentials (always keep an exported
backup), and do not describe it as audited, "unhackable", or formally
verified.

## Supported versions

Only the current live version at https://vault.bitbloomph.com/ is
supported. Security fixes land on `main` and are deployed there, and the
installed app offers each update with an in-app banner.

## Reporting a vulnerability

**Please do not open a public GitHub issue for a security vulnerability.**

The preferred way to report a vulnerability is
[GitHub Private Vulnerability Reporting](https://github.com/BitBloomPH/password-vault/security/advisories/new)
on this repository (Security tab → "Report a vulnerability"). This lets maintainers see and discuss the report privately before
any public disclosure.

If private reporting is unavailable, contact the maintainer directly rather
than filing a public issue or pull request that describes the exploit.

A useful report includes:

- a description of the vulnerability and its potential impact;
- steps to reproduce, using **fake/example data only**;
- affected file(s)/function(s) if known;
- any relevant browser/device/version information.

**Never include real vault credentials in a report** — no real master
passwords, recovery keys, exported `.pvault` backups, or decrypted vault
contents. Use synthetic example data when demonstrating an issue.

## Threat model assumptions

The vault aims to protect vault contents if the IndexedDB database or exported `.pvault` file is copied while the vault is locked.

It does not protect against:

- malware or a compromised browser/device while the vault is unlocked;
- malicious browser extensions with sufficient privileges;
- screen recording, clipboard inspection, or shoulder surfing (copied values are
  cleared from the clipboard after about 30 seconds, but only on a best-effort basis:
  on iPhone the clear happens on the next tap in the app or when the vault is locked,
  and any app or clipboard history can read the value before then);
- an attacker who learns the master password or recovery key;
- loss of all local browser data when no backup exists.

## Design rules

- Never persist the master password.
- Never persist the recovery key in plaintext.
- Never persist decrypted vault entries.
- Keep encryption versioned so algorithms and work factors can migrate.
- Do not put secrets in Vite environment variables; `VITE_*` values are public client bundle data.
- Keep decrypted vault data in memory only while unlocked.
- Export only encrypted records and wrapped key material.

## Independent review

The vault has not yet had a dedicated threat model or an independent security review. Until it has, it is not described as audited. Password managers are high-value security software, and working reliably day to day is not the same as passing an independent audit.
