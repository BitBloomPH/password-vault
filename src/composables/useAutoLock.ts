import { onBeforeUnmount, onMounted, watch } from 'vue'
import { useVaultStore } from '@/stores/vault'
import { shouldAutoLock } from '@/utils/autoLock'

/** How often to check while the app is on screen. Coarse is fine: it is a clock comparison. */
const CHECK_EVERY_MS = 15_000
/** A tap (including the start of a scroll), a keypress or a paste counts as activity. */
const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'input'] as const

/**
 * Calls `onLock` once the vault has been unlocked with no activity for the chosen time.
 * Time in the background counts: iOS pauses the check timer there, so we also check
 * the moment the app becomes visible again.
 */
export function useAutoLock(onLock: () => void): void {
  const vault = useVaultStore()
  let lastActivityAt = Date.now()
  let timer: number | undefined

  const markActive = () => {
    lastActivityAt = Date.now()
  }

  const check = () => {
    if (vault.unlocked && shouldAutoLock(lastActivityAt, Date.now(), vault.autoLockMinutes)) onLock()
  }

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') check()
  }

  // The countdown starts fresh at every unlock.
  watch(
    () => vault.unlocked,
    (unlocked) => unlocked && markActive(),
  )

  onMounted(() => {
    for (const name of ACTIVITY_EVENTS) window.addEventListener(name, markActive, { capture: true, passive: true })
    document.addEventListener('visibilitychange', onVisibilityChange)
    timer = window.setInterval(check, CHECK_EVERY_MS)
  })

  onBeforeUnmount(() => {
    for (const name of ACTIVITY_EVENTS) window.removeEventListener(name, markActive, { capture: true })
    document.removeEventListener('visibilitychange', onVisibilityChange)
    window.clearInterval(timer)
  })
}
