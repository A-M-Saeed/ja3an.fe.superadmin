import { Observable } from 'rxjs'
import type { PlatformRole } from '@core/auth/roles'

/**
 * PROPOSED endpoints, outside the 30 of the contract (see
 * specs/001-superadmin-portal/contracts/proposed/users-split.md).
 */

/** One restaurant of an owner (an owner can own several). */
export interface OwnerRestaurant {
  id: string
  nameAr?: string | null
  nameEn?: string | null
  isActive: boolean
  /** The plan of the restaurant: paid or free. */
  isPaid: boolean
}

/** `GET SuperAdmin/Users/Owners/{id}`. No phone or other contact data. */
export interface OwnerDetails {
  id: string
  name?: string | null
  email?: string | null
  roles: string[]
  restaurants: OwnerRestaurant[]
  /** Instant with offset, or `null`. */
  signUpDate?: string | null
  isBlocked: boolean
}

/** Error codes (`Result.error.code`) of the three proposed endpoints. */
export const USER_ACCOUNT_ERROR = {
  notFound: 'SuperAdmin.Users.NotFound',
  notPlatformUser: 'SuperAdmin.Users.NotPlatformUser',
  invalidRole: 'SuperAdmin.Users.InvalidRole',
  cannotChangeOwnRole: 'SuperAdmin.Users.CannotChangeOwnRole',
  lastSystemOwner: 'SuperAdmin.Users.LastSystemOwner',
  cannotResetOwnPassword: 'SuperAdmin.Users.CannotResetOwnPassword',
  resetNotAllowed: 'SuperAdmin.Users.ResetNotAllowed',
  /** 409: the target has no sign-in (Keycloak) account. */
  noIdentityAccount: 'SuperAdmin.Users.NoIdentityAccount',
  /** 400: a malformed id (before existence). */
  validationFailed: 'SuperAdmin.Validation.Failed',
  /**
   * 503 on ResetPassword (`error.code` is `503`): the reset email could not
   * be sent; nothing was audited, retry later.
   */
  resetEmailUnavailable: '503'
} as const

/** Every method resolves to the already-unwrapped value. */
export interface UserAccountsApi {
  getOwner(id: string): Observable<OwnerDetails>
  /** Sends a reset email link (not a temporary password). Audited. */
  resetPassword(id: string): Observable<void>
  /** Needs `ManagePlatformUsers`. Body `{ role }`. */
  changePlatformRole(id: string, role: PlatformRole): Observable<void>
}
