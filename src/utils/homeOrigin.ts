/**
 * Browsers keep a separate vault per origin (scheme + host + port). If the app runs anywhere
 * other than its configured home address, returns that address so the page can point there.
 * Returns undefined at home, when nothing is configured, or when the setting is invalid.
 */
export function otherHomeOrigin(currentOrigin: string, homeSetting: string | undefined): string | undefined {
  if (!homeSetting) return undefined

  let home: string
  try {
    // URL() normalises case, drops any path, and gives the same origin format as location.origin.
    home = new URL(homeSetting).origin
  } catch {
    return undefined
  }
  return currentOrigin === home ? undefined : home
}
