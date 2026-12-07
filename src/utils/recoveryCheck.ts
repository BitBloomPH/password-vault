/** How often to ask the user to prove they still have their recovery key. */
export const RECOVERY_CHECK_EVERY_DAYS = 90
/** How long "Remind me later" hides the reminder. */
export const RECOVERY_CHECK_SNOOZE_DAYS = 7

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * True when the last confirmed check is 90+ days old and the reminder is not snoozed.
 * An unreadable check date counts as due, so a damaged value never silences the reminder.
 */
export function isRecoveryCheckDue(verifiedAt: string, snoozedUntil: string | undefined, now: Date): boolean {
  if (snoozedUntil && Date.parse(snoozedUntil) > now.getTime()) return false
  const verified = Date.parse(verifiedAt)
  return Number.isNaN(verified) || now.getTime() - verified >= RECOVERY_CHECK_EVERY_DAYS * DAY_MS
}

/** The ISO time until which "Remind me later" hides the reminder. */
export function recoveryCheckSnoozeUntil(now: Date): string {
  return new Date(now.getTime() + RECOVERY_CHECK_SNOOZE_DAYS * DAY_MS).toISOString()
}
