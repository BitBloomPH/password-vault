import { describe, expect, it } from 'vitest'
import { isIosBrowserTab } from './displayMode'

describe('isIosBrowserTab', () => {
  it('is true in an iPhone/iPad Safari tab', () => {
    expect(isIosBrowserTab({ standalone: false, maxTouchPoints: 5 })).toBe(true)
  })

  it('is false in the installed Home Screen app', () => {
    expect(isIosBrowserTab({ standalone: true, maxTouchPoints: 5 })).toBe(false)
  })

  it('is false on browsers that do not have the iOS standalone flag (desktop, Android)', () => {
    expect(isIosBrowserTab({ maxTouchPoints: 5 })).toBe(false)
    expect(isIosBrowserTab({ maxTouchPoints: 0 })).toBe(false)
  })

  it('is false on a Mac without touch, even if the flag exists', () => {
    expect(isIosBrowserTab({ standalone: false, maxTouchPoints: 0 })).toBe(false)
  })
})
