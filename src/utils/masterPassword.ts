/** Length beats composition rules: a long passphrase is both stronger and easier to remember. */
export const MASTER_PASSWORD_MIN_LENGTH = 12

const TOO_SHORT = `Use a master password of at least ${MASTER_PASSWORD_MIN_LENGTH} characters.`
const GUESSABLE =
  'This password is too common or easy to guess. A passphrase of 4 random words is easier to remember and much stronger.'

// Words at the heart of most leaked passwords. A password whose letters are only these
// (alone, repeated or combined, e.g. "Summer2026!", "monkeydragon12") is refused.
const COMMON_WORDS = [
  'password', 'passwd', 'pass', 'qwerty', 'letmein', 'welcome', 'iloveyou', 'love', 'admin', 'login',
  'hello', 'monkey', 'dragon', 'football', 'baseball', 'soccer', 'sunshine', 'princess', 'master',
  'secret', 'superman', 'batman', 'shadow', 'trustno', 'whatever', 'freedom', 'starwars', 'pokemon',
  'computer', 'internet', 'changeme', 'test', 'user', 'guest', 'root', 'vault', 'abc', 'baby', 'angel',
  'summer', 'winter', 'spring', 'autumn', 'january', 'february', 'march', 'april', 'june', 'july',
  'august', 'september', 'october', 'november', 'december', 'monday', 'tuesday', 'wednesday',
  'thursday', 'friday', 'saturday', 'sunday',
]
const ONLY_COMMON_WORDS = new RegExp(`^(?:${COMMON_WORDS.join('|')})+$`)

// Alphabet and keyboard rows, forwards; backwards is checked too.
const SEQUENCES = ['abcdefghijklmnopqrstuvwxyz', 'qwertyuiopasdfghjklzxcvbnm']
const inSequence = (text: string) =>
  SEQUENCES.some((seq) => seq.includes(text) || [...seq].reverse().join('').includes(text))

/**
 * The letters of a password with the usual swaps undone: "P@ssw0rd2026!" gives "password".
 * Numbers and symbols at either end are dropped first, so a trailing year isn't read as letters.
 */
function lettersOf(password: string): string {
  return password
    .toLowerCase()
    .replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '')
    .replace(/[@4]/g, 'a')
    .replace(/[$5]/g, 's')
    .replace(/0/g, 'o')
    .replace(/[1!]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/7/g, 't')
    .replace(/[^\p{L}]/gu, '')
}

/** True for patterns attackers try first. Kept to clear cases so real passphrases pass. */
function isGuessable(password: string): boolean {
  // Repeats such as "aaaa…", "abab…", "1111…".
  if (new Set(password.toLowerCase()).size < 5) return true
  // No letters at all: usually a date or phone number.
  if (!/\p{L}/u.test(password)) return true
  const letters = lettersOf(password)
  return ONLY_COMMON_WORDS.test(letters) || inSequence(letters)
}

/** Common leaked passwords (see commonPasswords.ts), or null until loadCommonPasswords() has run. */
let commonPasswords: Set<string> | null = null

/**
 * Loads the common-password list once. Screens that set a master password call it when they
 * open, so the check on each keystroke includes the list; VaultService awaits it before saving.
 */
export async function loadCommonPasswords(): Promise<void> {
  if (commonPasswords) return
  const { COMMON_PASSWORDS } = await import('./commonPasswords')
  commonPasswords = new Set(COMMON_PASSWORDS.split('\n'))
}

/**
 * True if the password, or its core without leading/trailing digits and symbols, is on the
 * leaked list: "ManchesterUnited", "liverpool2024!". Always false before the list is loaded.
 */
function isCommonPassword(password: string): boolean {
  if (!commonPasswords) return false
  const lower = password.toLowerCase()
  const core = lower.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '')
  return commonPasswords.has(lower) || commonPasswords.has(core)
}

/** Returns a user-facing problem with a new master password, or '' when it is acceptable. */
export function masterPasswordProblem(value: string): string {
  // Count characters, not UTF-16 code units, so emoji are not double-counted.
  if ([...value].length < MASTER_PASSWORD_MIN_LENGTH || value.trim() === '') return TOO_SHORT
  if (isGuessable(value) || isCommonPassword(value)) return GUESSABLE
  return ''
}
