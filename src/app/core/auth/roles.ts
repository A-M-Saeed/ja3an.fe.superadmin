export const PLATFORM_ROLES = [
  'SystemOwner',
  'SystemAdmin',
  'SystemSupport'
] as const
export type PlatformRole = (typeof PLATFORM_ROLES)[number]

/** The backend's old name for the owner role. */
const LEGACY_ROLES: Readonly<Record<string, string>> = {
  Admin: 'SystemOwner'
}

/** Maps legacy role names to the current ones and removes duplicates. */
export function normalizeRoles(
  roles: readonly string[] | null | undefined
): string[] {
  const mapped = (roles ?? []).map((r) => LEGACY_ROLES[r] ?? r)
  return [...new Set(mapped)]
}

/** True when `roles` holds at least one platform role (legacy `Admin` counts). */
export function isPlatformUser(
  roles: readonly string[] | null | undefined
): boolean {
  const normalized = normalizeRoles(roles)
  return PLATFORM_ROLES.some((r) => normalized.includes(r))
}
