/** Replaces `mock-registry.ts` in the dev and production builds: no mock code. */

export async function installMockDevTools(): Promise<void> {
  // intentionally empty
}

export async function loadMockAdminSwitch(): Promise<unknown | null> {
  return null
}
