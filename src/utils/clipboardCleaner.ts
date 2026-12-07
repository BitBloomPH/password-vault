/** How long a copied password stays on the clipboard before the app tries to clear it. */
export const CLIPBOARD_CLEAR_AFTER_MS = 30_000

interface WritableClipboard {
  writeText(text: string): Promise<void>
}

/**
 * Copies values and clears them from the clipboard later. Best effort: iOS only allows
 * clipboard writes during a tap, so a refused clear stays pending and the caller retries
 * on the next tap. It never reads the clipboard (that shows a Paste prompt on iOS), so a
 * clear can also remove something the user copied elsewhere in the meantime.
 */
export function createClipboardCleaner(clipboard: WritableClipboard, now: () => number = Date.now) {
  let clearAt: number | null = null

  async function copy(text: string): Promise<void> {
    await clipboard.writeText(text)
    clearAt = now() + CLIPBOARD_CLEAR_AFTER_MS
  }

  /** Clears the clipboard if a clear is due (or pending at all, when `force`). Never throws. */
  async function clearIfDue(force = false): Promise<void> {
    if (clearAt === null || (!force && now() < clearAt)) return
    const clearing = clearAt
    try {
      await clipboard.writeText('')
      // A copy made while this write was in flight has its own schedule; keep it.
      if (clearAt === clearing) clearAt = null
    } catch {
      // Refused (no tap on iOS, or the page is not focused): stays pending for the next try.
    }
  }

  return { copy, clearIfDue, isPending: () => clearAt !== null }
}
