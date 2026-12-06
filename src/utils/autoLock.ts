/** The "Auto-lock after" choices in Settings, in minutes. */
export const AUTO_LOCK_CHOICES = [1, 5, 15] as const
export type AutoLockMinutes = (typeof AUTO_LOCK_CHOICES)[number]
export const DEFAULT_AUTO_LOCK_MINUTES: AutoLockMinutes = 5

/** A stored or chosen value as one of the choices; anything else means the default. */
export function parseAutoLockMinutes(value: unknown): AutoLockMinutes {
  return AUTO_LOCK_CHOICES.includes(value as AutoLockMinutes) ? (value as AutoLockMinutes) : DEFAULT_AUTO_LOCK_MINUTES
}

/**
 * True once `minutes` have passed since the last tap or keypress. Compares clock times
 * rather than running a countdown, because iOS pauses timers while the app is in the
 * background; time spent there counts as inactivity.
 */
export function shouldAutoLock(lastActivityAt: number, now: number, minutes: number): boolean {
  return now - lastActivityAt >= minutes * 60_000
}
