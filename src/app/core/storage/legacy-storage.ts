/** Keys earlier builds wrote and nothing reads any more. */
export const LEGACY_STORAGE_KEYS = ['sa_view'] as const

/** One-time cleanup at app start; storage may be blocked, so never throws. */
export function removeLegacyStorageKeys(): void {
  for (const key of LEGACY_STORAGE_KEYS) {
    try {
      localStorage.removeItem(key)
    } catch {
      // Storage unavailable: nothing to clean.
    }
  }
}
