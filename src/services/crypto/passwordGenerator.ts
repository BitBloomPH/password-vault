import { masterPasswordProblem } from '@/utils/masterPassword'

export const MIN_PASSWORD_LENGTH = 12
export const MAX_PASSWORD_LENGTH = 64
export const DEFAULT_PASSWORD_LENGTH = 20

// Look-alike characters (0 O 1 l I) are left out so a password can be read and typed.
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const LOWER = 'abcdefghijkmnopqrstuvwxyz'
const DIGITS = '23456789'
// Symbols most sites accept; no quotes, brackets, slashes or spaces.
const SYMBOLS = '!#$%&*+-=?@^_'

type RandomSource = (array: Uint32Array<ArrayBuffer>) => Uint32Array<ArrayBuffer>

const cryptoRandom: RandomSource = (array) => crypto.getRandomValues(array)

/**
 * A uniformly random integer in [0, n). Values from the top of the 32-bit range that would
 * make `% n` favour small results are drawn again. Exported for tests.
 */
export function randomIndex(n: number, random: RandomSource = cryptoRandom): number {
  const limit = 2 ** 32 - (2 ** 32 % n)
  const buffer = new Uint32Array(1)
  for (;;) {
    const value = random(buffer)[0]
    if (value < limit) return value % n
  }
}

/**
 * A random password with at least one upper, lower, digit and (if `symbols`) symbol, since
 * many sites require each. The required characters are shuffled in with the rest.
 */
export function generatePassword(
  { length = DEFAULT_PASSWORD_LENGTH, symbols = true }: { length?: number; symbols?: boolean } = {},
  random: RandomSource = cryptoRandom,
): string {
  if (!Number.isInteger(length) || length < MIN_PASSWORD_LENGTH || length > MAX_PASSWORD_LENGTH) {
    throw new Error(`Choose a length from ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH}.`)
  }

  const sets = symbols ? [UPPER, LOWER, DIGITS, SYMBOLS] : [UPPER, LOWER, DIGITS]
  const all = sets.join('')
  const pick = (chars: string) => chars[randomIndex(chars.length, random)]

  const chars = sets.map(pick)
  while (chars.length < length) chars.push(pick(all))

  // Fisher–Yates shuffle, so the required characters can land anywhere.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1, random)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}

/** `count` words picked at random from `words`, joined with hyphens. Exported for tests. */
export function pickPassphrase(words: readonly string[], count: number, random: RandomSource = cryptoRandom): string {
  return Array.from({ length: count }, () => words[randomIndex(words.length, random)]).join('-')
}

/**
 * A master password suggestion: 4 random words from the EFF list (about 52 bits), e.g.
 * "tidal-mango-orbit-fence". The list loads on first use, so it stays out of the main bundle.
 */
export async function generatePassphrase(): Promise<string> {
  const { EFF_WORDS } = await import('./effWordlist')
  // Very rarely all 4 words are on the common-word list; draw again so a suggestion always passes.
  for (;;) {
    const passphrase = pickPassphrase(EFF_WORDS, 4)
    if (!masterPasswordProblem(passphrase)) return passphrase
  }
}
