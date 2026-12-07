type NavigatorLike = { standalone?: boolean; maxTouchPoints: number }

/**
 * True when the vault is open in a Safari tab on iPhone/iPad, not the Home Screen app.
 * `navigator.standalone` only exists in Apple's mobile WebKit: false in a tab, true in the
 * installed app. Touch support rules out a Mac. This can't tell whether the app is installed.
 */
export function isIosBrowserTab(nav: NavigatorLike = globalThis.navigator as NavigatorLike): boolean {
  return nav?.standalone === false && nav.maxTouchPoints > 0
}
