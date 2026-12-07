# Browser checks (Playwright, Python)

End-to-end checks that drive the real app in headless Chromium and WebKit at
iPhone screen size. They use **dummy data only**, each in a fresh browser
profile, so they never touch a real vault.

## Setup (once)

```sh
pip install playwright
python -m playwright install chromium webkit
```

## Run

```sh
npm run test:e2e            # both engines
python e2e/run_all.py webkit  # one engine
```

The runner starts a Vite dev server on port 5173 and stops it afterwards; the
update check builds `dist/` twice and serves it on port 4173 itself. Both
ports must be free. Screenshots and temporary backup files go to
`e2e/output/` (git-ignored).

## What each script checks

| Script | Covers |
| --- | --- |
| `setup_flow.py` | 3-step setup: nothing stored before the recovery key is pasted back; wrong key rejected; "Show the key again" / "Start over"; clipboard cleared (readable in Chromium only); confirmed key recovers the vault. |
| `restore_flow.py` | Restore on a new device and over an existing vault: non-backup file, wrong secret (nothing changes), replace warning with entry counts, "export current vault first", restore with master password or recovery key. |
| `share_flow.py` | iPhone-style export via a stand-in share sheet: shared `.pvault`, dismissing is not an error and not recorded; 12-character password rule on setup. Needs `restore_flow.py` to run first (reuses its backup file). |
| `change_password_flow.py` | Settings → change master password: short/mismatched new password flagged; wrong current password refused; Cancel clears; success keeps the vault open; after locking the old password fails and the new one unlocks with entries intact. |
| `auto_lock_flow.py` | Fake page clock: 5 min default; a tap resets the countdown; idle time locks and the unlock screen says why; the chosen time survives a reload; returning from the background with timers paused locks at once. |
| `recovery_key_flow.py` | Fake page clock: no reminder on a new vault; reminder 91 days later; "Remind me later" hides it for a week; Check now refuses a wrong key and confirms the right one; Create new key refuses a mismatch and a wrong master password, then replaces the key; the old key no longer recovers the vault, the new one does. |
| `clipboard_flow.py` | Real clipboard (Chromium): a copied password is gone 30 s later; Lock clears it at once. Stand-in clipboard with Safari's "only during a tap" rule (both engines): the timed clear is refused and happens on the next tap; tapping Lock clears it; nothing is cleared if nothing was copied. |
| `generator_flow.py` | Strength hint for typed passwords; password masked until Show; Generate gives 20 characters with a symbol; the length slider and Symbols switch regenerate, but leave a typed password alone; a generated password is saved; editing warns before replacing it. |
| `emergency_kit_flow.py` | Kit offered at setup step 2; the print sheet holds the grouped key and a QR code and is the only thing printed; "Save as image" gives a dated 1080 px PNG; the kit leaves the page once setup moves on; Check key accepts the grouped key and offers a kit; a key typed in groups recovers the vault. (QR decoding was checked once by hand with OpenCV.) |
| `update_flow.py` | Production build: a new deploy shows the update banner without reloading or locking; "Later" hides it; "Update now" loads the new build. |

## Not covered (check on the iPhone)

The real iOS share sheet and Files picker, clipboard clearing in Safari, and
update behaviour of the installed app. See the on-device checklist in
`docs/README_REVIEW_AND_PLAN.md`.
