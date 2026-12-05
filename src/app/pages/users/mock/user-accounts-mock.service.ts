import { Injectable, inject } from '@angular/core'
import { Observable } from 'rxjs'
import { mockAccountById } from '@core/auth/mock/auth-mock.data'
import {
  canChangePlatformRoles,
  isPlatformRoleCode,
  MANAGE_PLATFORM_USERS,
  resetPasswordDecision,
  type ResetTargetKind
} from '@core/auth/user-admin-rules'
import type { PlatformRole } from '@core/auth/roles'
import { ApiError } from '@core/http/api-error'
import { MockAdminService } from '@core/mocks/dev/mock-admin.service'
import { isMockFlagOn, mockGuard } from '@core/mocks/mock-failure-guard'
import { SA_MOCK_LATENCY, respond } from '@core/mocks/mock-latency'
import { fail, forbidden, unauthenticated } from '@core/mocks/mock-responses'
import {
  OwnerDetails,
  USER_ACCOUNT_ERROR,
  UserAccountsApi
} from '../user-accounts-api.types'
import { MockUser, signUpInstant, usersSeed } from './users-mock.data'

/** Reset targets by user type; anything else is refused. */
const RESET_KIND: Partial<Record<string, ResetTargetKind>> = {
  RestaurantOwner: 'owner',
  RestaurantStaff: 'staff',
  PlatformUser: 'platform'
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** What the mock records per reset (the real backend audits it). */
export interface MockResetRecord {
  targetId: string
  byId: string
}

/**
 * Mock of the PROPOSED `Users/Owners/{id}`, `Users/{id}/ResetPassword` and
 * `Users/{id}/PlatformRole`. The acting admin is the current mock admin
 * (session `sub`); the rules mirror the users-split contract.
 *
 * Pretend server state is in memory: a role change rewrites the seed user
 * (reload resets it). The acting admin's own roles and permissions always come
 * from the mock account table, as in the session.
 */
@Injectable({ providedIn: 'root' })
export class UserAccountsMockService implements UserAccountsApi {
  private readonly latency = inject(SA_MOCK_LATENCY)
  private readonly admin = inject(MockAdminService)

  /** Test and dev hook: the resets the mock accepted. */
  readonly resets: MockResetRecord[] = []

  getOwner(id: string): Observable<OwnerDetails> {
    return respond(() => {
      mockGuard('dashboard', 'UserAccounts.getOwner')
      this.actor()
      const owner = this.find(id)
      if (owner.userType !== 'RestaurantOwner') this.notFound()
      return {
        id: owner.id,
        name: owner.name,
        email: owner.email,
        roles: [...owner.roles],
        restaurants: owner.ownedRestaurants.map((r) => ({
          id: r.id,
          nameAr: r.nameAr,
          nameEn: r.nameEn,
          isActive: r.isActive,
          isPaid: r.isPaid
        })),
        signUpDate: signUpInstant(owner, usersSeed().today),
        isBlocked: owner.isBlocked
      }
    }, this.latency)
  }

  resetPassword(id: string): Observable<void> {
    return respond(() => {
      mockGuard('edit', 'UserAccounts.resetPassword')
      const actor = this.actor()
      // Fixed backend order: permission, malformed id (400), existence (404),
      // own account (409), the matrix (403; a platform target is refused for
      // every actor), no identity account (409), then the send (503).
      if (!canChangePlatformRoles(actor.permissions)) {
        throw forbidden(MANAGE_PLATFORM_USERS)
      }
      const target = this.find(id, true)
      if (target.id === actor.id) {
        throw fail(USER_ACCOUNT_ERROR.cannotResetOwnPassword, 409)
      }
      if (target.userType === 'PlatformUser') {
        throw fail(USER_ACCOUNT_ERROR.resetNotAllowed, 403)
      }
      const targetKind = RESET_KIND[target.userType]
      if (!targetKind) throw fail(USER_ACCOUNT_ERROR.resetNotAllowed, 403)
      const decision = resetPasswordDecision({
        actorId: actor.id,
        actorRoles: actor.roles,
        targetId: target.id,
        targetKind
      })
      if (decision === 'own') {
        throw fail(USER_ACCOUNT_ERROR.cannotResetOwnPassword, 409)
      }
      if (decision === 'forbidden') {
        throw fail(USER_ACCOUNT_ERROR.resetNotAllowed, 403)
      }
      if (target.hasIdentityAccount === false) {
        throw fail(USER_ACCOUNT_ERROR.noIdentityAccount, 409)
      }
      if (isMockFlagOn('resetEmailFail')) {
        // Nothing is audited when the email cannot be sent.
        throw new ApiError({
          status: 503,
          code: USER_ACCOUNT_ERROR.resetEmailUnavailable
        })
      }
      this.resets.push({ targetId: target.id, byId: actor.id })
    }, this.latency)
  }

  changePlatformRole(id: string, role: PlatformRole): Observable<void> {
    return respond(() => {
      mockGuard('edit', 'UserAccounts.changePlatformRole')
      const actor = this.actor()
      if (!canChangePlatformRoles(actor.permissions)) {
        throw forbidden(MANAGE_PLATFORM_USERS)
      }
      const target = this.find(id, true)
      if (target.userType !== 'PlatformUser') {
        throw fail(USER_ACCOUNT_ERROR.notPlatformUser, 400)
      }
      if (!isPlatformRoleCode(role as string)) {
        throw fail(USER_ACCOUNT_ERROR.invalidRole, 400, [
          { code: 'role', message: USER_ACCOUNT_ERROR.invalidRole }
        ])
      }
      // Order: permission, existence, platform target, role validity, last
      // SystemOwner (even when he targets himself), then own account (any
      // role, including the same one: never a no-op 200).
      const wasOwner = target.roles.includes('SystemOwner')
      if (wasOwner && role !== 'SystemOwner') {
        const owners = usersSeed().users.filter(
          (u) =>
            u.userType === 'PlatformUser' && u.roles.includes('SystemOwner')
        )
        if (owners.length <= 1) {
          throw fail(USER_ACCOUNT_ERROR.lastSystemOwner, 409)
        }
      }
      if (target.id === actor.id) {
        throw fail(USER_ACCOUNT_ERROR.cannotChangeOwnRole, 409)
      }
      target.roles = [role]
    }, this.latency)
  }

  /** The signed-in mock admin, or the 401 of an unknown session. */
  private actor(): { id: string; roles: string[]; permissions: string[] } {
    const id = this.admin.currentAdminId()
    const account = id ? mockAccountById(id) : undefined
    if (!id || !account) throw unauthenticated()
    return {
      id,
      roles: account.roles,
      permissions: account.permissions
    }
  }

  /** `strictId`: a malformed id is 400 `SuperAdmin.Validation.Failed` first. */
  private find(id: string, strictId = false): MockUser {
    if (strictId && !GUID.test(id)) {
      throw fail(USER_ACCOUNT_ERROR.validationFailed, 400, [
        { code: 'id', message: USER_ACCOUNT_ERROR.validationFailed }
      ])
    }
    const user = GUID.test(id)
      ? usersSeed().users.find((u) => u.id === id)
      : undefined
    if (!user) this.notFound()
    return user as MockUser
  }

  private notFound(): never {
    throw fail(USER_ACCOUNT_ERROR.notFound, 404)
  }
}
