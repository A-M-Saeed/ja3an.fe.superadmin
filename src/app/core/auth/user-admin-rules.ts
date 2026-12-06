import { PLATFORM_ROLES, type PlatformRole, normalizeRoles } from './roles'

/**
 * PROPOSED narrow permission (users-split contract): changing a platform
 * user's role. Kept separate from `PlatformAdministration` so the grant below
 * can be narrowed without touching any guard.
 */
export const MANAGE_PLATFORM_USERS = 'ManagePlatformUsers'

/**
 * THE one place that says which platform roles hold `ManagePlatformUsers`.
 * TEAM DECISION (for now): all three roles hold it. This may be narrowed back
 * to `['SystemOwner']` later: that is a one-line change here. SECURITY NOTE:
 * while SystemSupport holds it he can promote another account to SystemOwner;
 * the own-role and last-owner guards still apply.
 */
export const MANAGE_PLATFORM_USERS_ROLES: readonly PlatformRole[] = [
  'SystemOwner',
  'SystemAdmin',
  'SystemSupport'
]

/** Permissions a mock platform account carries, given its single role. */
export function mockPermissionsForRole(role: PlatformRole): string[] {
  return MANAGE_PLATFORM_USERS_ROLES.includes(role)
    ? ['PlatformAdministration', MANAGE_PLATFORM_USERS]
    : ['PlatformAdministration']
}

/** What a reset-password target is, as far as the rules care. */
export type ResetTargetKind = 'owner' | 'staff' | 'platform'

export type ResetDecision = 'allowed' | 'own' | 'forbidden'

export interface ResetPasswordCheck {
  actorId: string | null | undefined
  actorRoles: readonly string[] | null | undefined
  targetId: string
  targetKind: ResetTargetKind
}

/** True when `permissions` holds `ManagePlatformUsers`. */
export function canChangePlatformRoles(
  permissions: readonly string[] | null | undefined
): boolean {
  return (permissions ?? []).includes(MANAGE_PLATFORM_USERS)
}

/**
 * The reset-password decision. Fixed backend order: own account first (409)
 * for every target type, then the matrix. Platform users are refused for
 * EVERY actor for
 * now (backend: 403 `SuperAdmin.Users.ResetNotAllowed` until the Keycloak
 * realm for platform users is confirmed). Nobody resets himself. SystemSupport
 * resets restaurant owners and restaurant staff; SystemOwner and SystemAdmin
 * reset owners and staff. Client checks only hide UI; the backend enforces them.
 */
export function resetPasswordDecision(
  check: ResetPasswordCheck
): ResetDecision {
  if (check.actorId && check.actorId === check.targetId) return 'own'
  if (check.targetKind === 'platform') return 'forbidden'
  const roles = normalizeRoles(check.actorRoles)
  if (roles.includes('SystemOwner') || roles.includes('SystemAdmin')) {
    return 'allowed'
  }
  if (
    roles.includes('SystemSupport') &&
    (check.targetKind === 'owner' || check.targetKind === 'staff')
  ) {
    return 'allowed'
  }
  return 'forbidden'
}

/**
 * Reset password needs `ManagePlatformUsers` AND the matrix to allow it.
 * `permissions` is the actor's permission list (same constant as the role
 * change: `MANAGE_PLATFORM_USERS_ROLES` decides who holds it).
 */
export function canResetPassword(
  permissions: readonly string[] | null | undefined,
  check: ResetPasswordCheck
): boolean {
  return (
    canChangePlatformRoles(permissions) &&
    resetPasswordDecision(check) === 'allowed'
  )
}

export function isPlatformRoleCode(code: string): code is PlatformRole {
  return (PLATFORM_ROLES as readonly string[]).includes(code)
}
