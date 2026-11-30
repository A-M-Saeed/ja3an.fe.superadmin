import { PLATFORM_ROLES, type PlatformRole, normalizeRoles } from './roles'

/**
 * PROPOSED narrow permission (users-split contract): changing a platform
 * user's role. Held ONLY by SystemOwner. `PlatformAdministration` (held by all
 * three roles) must not guard it: SystemSupport could promote himself.
 */
export const MANAGE_PLATFORM_USERS = 'ManagePlatformUsers'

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
 * The reset-password matrix. Nobody resets himself. SystemSupport resets
 * restaurant owners and restaurant staff, never platform users; SystemOwner
 * and SystemAdmin reset all three. Client checks only hide UI; the backend enforces them.
 */
export function resetPasswordDecision(
  check: ResetPasswordCheck
): ResetDecision {
  if (check.actorId && check.actorId === check.targetId) return 'own'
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

export function isPlatformRoleCode(code: string): code is PlatformRole {
  return (PLATFORM_ROLES as readonly string[]).includes(code)
}
