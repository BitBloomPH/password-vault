export type StrengthLevel = 'weak' | 'fair' | 'strong'

const LABELS: Record<StrengthLevel, string> = {
  weak: 'Weak: short or repetitive. Try Generate.',
  fair: 'Fair: a longer password is safer.',
  strong: 'Strong',
}

const KINDS = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/]

/**
 * A rough hint for a password the user typed, from length and variety only. It cannot
 * spot common or reused passwords, so it never claims more than that. `null` when empty.
 */
export function describePasswordStrength(password: string): { level: StrengthLevel; label: string } | null {
  if (!password) return null

  // Count characters, not UTF-16 code units, so emoji are not double-counted.
  const chars = [...password]
  const distinct = new Set(chars).size
  const kinds = KINDS.filter((kind) => kind.test(password)).length

  let level: StrengthLevel = 'fair'
  if (chars.length < 10 || distinct < 5) level = 'weak'
  else if (chars.length >= 16 || (chars.length >= 12 && kinds >= 3)) level = 'strong'

  return { level, label: LABELS[level] }
}
