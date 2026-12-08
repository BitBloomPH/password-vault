export type PersistenceResult = 'persisted' | 'not-persisted' | 'unsupported'

type PersistApi = Pick<StorageManager, 'persist' | 'persisted'>

/**
 * Asks the browser to keep this origin's storage (IndexedDB) instead of evicting
 * it under storage pressure. This does NOT protect against the user clearing site
 * data, so encrypted manual backups remain necessary. Never throws.
 */
export async function requestPersistentStorage(
  storage: PersistApi | undefined = globalThis.navigator?.storage,
): Promise<PersistenceResult> {
  if (!storage || typeof storage.persist !== 'function' || typeof storage.persisted !== 'function') {
    return 'unsupported'
  }
  try {
    if (await storage.persisted()) return 'persisted'
    return (await storage.persist()) ? 'persisted' : 'not-persisted'
  } catch {
    return 'not-persisted'
  }
}

export interface StorageProtection {
  label: string
  detail: string
  atRisk: boolean
}

/** Settings text for the browser's answer. Unsupported counts as at risk: nothing was promised. */
export function describeStorageProtection(result: PersistenceResult): StorageProtection {
  if (result === 'persisted') {
    return {
      label: 'Kept by this browser',
      detail: "Won't be cleared to free up space. Removing the app or clearing website data still deletes it.",
      atRisk: false,
    }
  }
  return {
    label: 'May be cleared when the device is low on space',
    detail: 'The browser made no promise to keep this vault. Keep your backup up to date.',
    atRisk: true,
  }
}
