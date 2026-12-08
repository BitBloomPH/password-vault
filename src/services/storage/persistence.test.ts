import { describe, expect, it, vi } from 'vitest'
import { describeStorageProtection, requestPersistentStorage } from './persistence'

describe('requestPersistentStorage', () => {
  it('reports unsupported when the Storage API is missing', async () => {
    expect(await requestPersistentStorage(undefined)).toBe('unsupported')
  })

  it('does not ask again when storage is already persisted', async () => {
    const persist = vi.fn(async () => true)
    const result = await requestPersistentStorage({ persisted: async () => true, persist })
    expect(result).toBe('persisted')
    expect(persist).not.toHaveBeenCalled()
  })

  it('asks the browser and reports when it is granted', async () => {
    const result = await requestPersistentStorage({ persisted: async () => false, persist: async () => true })
    expect(result).toBe('persisted')
  })

  it('reports not-persisted when the browser declines', async () => {
    const result = await requestPersistentStorage({ persisted: async () => false, persist: async () => false })
    expect(result).toBe('not-persisted')
  })

  it('never throws if the browser API fails', async () => {
    const result = await requestPersistentStorage({
      persisted: async () => {
        throw new Error('boom')
      },
      persist: async () => true,
    })
    expect(result).toBe('not-persisted')
  })
})

describe('describeStorageProtection', () => {
  it('says the vault is kept when the browser agreed', () => {
    expect(describeStorageProtection('persisted')).toEqual({
      label: 'Kept by this browser',
      detail: "Won't be cleared to free up space. Removing the app or clearing website data still deletes it.",
      atRisk: false,
    })
  })

  it('warns when the browser declined', () => {
    const result = describeStorageProtection('not-persisted')
    expect(result.atRisk).toBe(true)
    expect(result.label).toBe('May be cleared when the device is low on space')
  })

  it('warns when the browser has no way to ask', () => {
    const result = describeStorageProtection('unsupported')
    expect(result.atRisk).toBe(true)
    expect(result.label).toBe('May be cleared when the device is low on space')
  })
})
