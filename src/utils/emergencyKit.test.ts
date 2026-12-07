import { describe, expect, it } from 'vitest'
import { buildEmergencyKit, groupRecoveryKey } from './emergencyKit'

const KEY = '0uNgMsq8-FQzIjIn4ablwe0tpcbrLHRkqXXQskoUb6Y' // 43 characters, like a real key

describe('groupRecoveryKey', () => {
  it('splits the key into groups of 4 for copying by hand', () => {
    expect(groupRecoveryKey(KEY)).toBe('0uNg Msq8 -FQz IjIn 4abl we0t pcbr LHRk qXXQ skoU b6Y')
  })

  it('loses nothing: removing the spaces gives the key back', () => {
    expect(groupRecoveryKey(KEY).replace(/ /g, '')).toBe(KEY)
  })
})

describe('buildEmergencyKit', () => {
  const kit = buildEmergencyKit(KEY, new Date(2026, 11, 6, 9, 30))

  it('carries the exact key for the QR code and the grouped key for reading', () => {
    expect(kit.recoveryKey).toBe(KEY)
    expect(kit.groupedKey).toBe(groupRecoveryKey(KEY))
  })

  it('names a dated PNG file', () => {
    expect(kit.fileName).toBe('local-vault-emergency-kit-2026-12-06.png')
  })

  it('shows the date it was made', () => {
    expect(kit.madeOn).toBe(new Date(2026, 11, 6).toLocaleDateString(undefined, { dateStyle: 'long' }))
  })

  it('explains how to use the key and how to keep it', () => {
    const text = kit.instructions.join(' ')
    expect(text).toContain('Recovery key')
    expect(text).toContain('spaces do not matter')
    expect(text).toContain('new phone')
    expect(text).toContain('Keep this page private')
    expect(text).toContain('new recovery key')
  })

  it('never includes the master password or anything other than the key', () => {
    expect(Object.keys(kit).sort()).toEqual(['fileName', 'groupedKey', 'instructions', 'madeOn', 'recoveryKey'])
  })
})
