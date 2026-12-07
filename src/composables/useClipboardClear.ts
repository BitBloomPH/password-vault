import { onBeforeUnmount, onMounted } from 'vue'
import { CLIPBOARD_CLEAR_AFTER_MS, createClipboardCleaner } from '@/utils/clipboardCleaner'

// One cleaner for the whole app. navigator.clipboard is read on use, not at import.
const cleaner = createClipboardCleaner({ writeText: (text) => navigator.clipboard.writeText(text) })
let timer: number | undefined

/** Copies a value and clears it from the clipboard ~30 s later (best effort). */
export async function copyAndClearLater(text: string): Promise<void> {
  await cleaner.copy(text)
  window.clearTimeout(timer)
  timer = window.setTimeout(() => void cleaner.clearIfDue(), CLIPBOARD_CLEAR_AFTER_MS)
}

/**
 * Clears anything the app copied, now. Call it first thing in a tap handler (e.g. Lock):
 * iOS only allows the write while handling a tap.
 */
export function clearCopiedNow(): Promise<void> {
  return cleaner.clearIfDue(true)
}

// Events that let iOS write to the clipboard. pointerup, not pointerdown: a touch's
// pointerdown does not count as a user gesture.
const GESTURE_EVENTS = ['pointerup', 'keydown'] as const

/**
 * Retries an overdue clear that the browser refused (iOS without a tap, or the app was
 * in the background) on the next tap or keypress, and when the app is shown again.
 */
export function useClipboardClear(): void {
  const retry = () => void cleaner.clearIfDue()
  const onVisibilityChange = () => document.visibilityState === 'visible' && retry()

  onMounted(() => {
    for (const name of GESTURE_EVENTS) window.addEventListener(name, retry, { capture: true, passive: true })
    document.addEventListener('visibilitychange', onVisibilityChange)
  })

  onBeforeUnmount(() => {
    for (const name of GESTURE_EVENTS) window.removeEventListener(name, retry, { capture: true })
    document.removeEventListener('visibilitychange', onVisibilityChange)
  })
}
