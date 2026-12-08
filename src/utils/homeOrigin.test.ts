import { describe, expect, it } from 'vitest'
import { otherHomeOrigin } from './homeOrigin'

describe('otherHomeOrigin', () => {
  it('is undefined when no home address is configured', () => {
    expect(otherHomeOrigin('https://preview.example.com', undefined)).toBeUndefined()
    expect(otherHomeOrigin('https://preview.example.com', '')).toBeUndefined()
  })

  it('is undefined at the home address', () => {
    expect(otherHomeOrigin('https://vault.example.com', 'https://vault.example.com')).toBeUndefined()
  })

  it('ignores a trailing slash, a path and letter case in the setting', () => {
    expect(otherHomeOrigin('https://vault.example.com', 'https://Vault.Example.com/')).toBeUndefined()
    expect(otherHomeOrigin('https://vault.example.com', 'https://vault.example.com/vault')).toBeUndefined()
  })

  it('returns the home address when running somewhere else', () => {
    expect(otherHomeOrigin('https://abc123.preview.example.com', 'https://vault.example.com')).toBe(
      'https://vault.example.com',
    )
  })

  it('treats a different port or scheme as a different address', () => {
    expect(otherHomeOrigin('https://vault.example.com:8443', 'https://vault.example.com')).toBe(
      'https://vault.example.com',
    )
    expect(otherHomeOrigin('http://vault.example.com', 'https://vault.example.com')).toBe('https://vault.example.com')
  })

  it('is undefined when the setting is not a valid address', () => {
    expect(otherHomeOrigin('https://vault.example.com', 'not a url')).toBeUndefined()
  })
})
