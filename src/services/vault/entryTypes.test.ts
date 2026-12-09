import { describe, expect, it } from 'vitest'
import { cardLastFour, readEntry, searchableText, toEntryFields } from './entryTypes'
import type { VaultEntry } from '@/types/vault'

const DATES = { id: 'a', createdAt: 'c', updatedAt: 'u' }

describe('toEntryFields', () => {
  it('keeps only the fields of the entry type', () => {
    const input = { type: 'wifi', title: 'Home', password: 'p', security: 'WPA3', notes: '', cvv: '1' }
    expect(toEntryFields(input as never)).toEqual({
      type: 'wifi',
      title: 'Home',
      password: 'p',
      security: 'WPA3',
      notes: '',
    })
  })

  it('falls back to WPA2 for an unknown Wi-Fi security value', () => {
    const input = { type: 'wifi', title: 'Home', password: 'p', security: 'bogus', notes: '' }
    expect(toEntryFields(input as never)).toMatchObject({ security: 'WPA2' })
  })
})

describe('readEntry', () => {
  it('reads an entry saved before types existed as a website login', () => {
    const legacy = { ...DATES, title: 'Old', username: 'u', password: 'p', url: 'https://x', notes: '' }
    expect(readEntry(legacy)).toEqual({ ...legacy, type: 'login' })
  })

  it('reads an unknown type as a login marked unsupported', () => {
    expect(readEntry({ ...DATES, type: 'future-thing', title: 'T', password: 'p' })).toEqual({
      ...DATES,
      type: 'login',
      title: 'T',
      username: '',
      password: 'p',
      url: '',
      notes: '',
      unsupported: true,
    })
  })

  it('does not mark known types or old entries without a type as unsupported', () => {
    expect(readEntry({ ...DATES, title: 'Old', password: 'p' })).not.toHaveProperty('unsupported')
    expect(readEntry({ ...DATES, type: 'wifi', title: 'Home', password: 'p' })).not.toHaveProperty('unsupported')
  })

  it('keeps the secret fields of a card', () => {
    const card = {
      ...DATES,
      type: 'card',
      title: 'Visa',
      cardholder: 'A Person',
      number: '4111',
      expiry: '01/30',
      cvv: '123',
      pin: '9999',
      notes: '',
    }
    expect(readEntry(card)).toEqual(card)
  })
})

describe('searchableText', () => {
  it('never includes card secrets or notes', () => {
    const card: VaultEntry = {
      ...DATES,
      type: 'card',
      title: 'Visa',
      cardholder: 'A Person',
      number: '4111',
      expiry: '01/30',
      cvv: '123',
      pin: '9999',
      notes: 'secret',
    }
    const text = searchableText(card)
    expect(text).toContain('A Person')
    for (const hidden of ['4111', '123', '9999', 'secret']) expect(text).not.toContain(hidden)
  })

  it('includes username and URL but not the password of a login', () => {
    const login: VaultEntry = {
      ...DATES,
      type: 'login',
      title: 'Site',
      username: 'me',
      password: 'pw',
      url: 'https://site',
      notes: '',
    }
    const text = searchableText(login)
    expect(text).toEqual(expect.arrayContaining(['Site', 'me', 'https://site']))
    expect(text).not.toContain('pw')
  })
})

describe('cardLastFour', () => {
  it('returns the last four digits, ignoring spaces', () => {
    expect(cardLastFour('4111 1111 1111 1234')).toBe('1234')
  })

  it('returns nothing for fewer than four digits', () => {
    expect(cardLastFour('12')).toBe('')
    expect(cardLastFour('')).toBe('')
  })
})
