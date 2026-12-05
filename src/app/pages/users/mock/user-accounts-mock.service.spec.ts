import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { MOCK_ADMINS } from '@core/auth/mock/auth-mock.data'
import type { PlatformRole } from '@core/auth/roles'
import { ApiError } from '@core/http/api-error'
import { MockAdminService } from '@core/mocks/dev/mock-admin.service'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
import { mockStore } from '@core/mocks/mock-store'
import { installMockStateReset } from '@core/mocks/testing/reset-mock-state'
import { UserAccountsMockService } from './user-accounts-mock.service'
import {
  MIN_STAFF_PER_OWNER,
  resetUsersSeed,
  usersSeed
} from './users-mock.data'

const [OWNER, ADMIN, SUPPORT] = MOCK_ADMINS.map((a) => a.id)

const errorOf = async (p: Promise<unknown>): Promise<ApiError> => {
  try {
    await p
  } catch (e) {
    return e as ApiError
  }
  throw new Error('expected a failure')
}

describe('UserAccountsMockService', () => {
  installMockStateReset()
  afterAll(resetUsersSeed)
  let svc: UserAccountsMockService
  let actor: string | null

  beforeEach(() => {
    resetUsersSeed()
    actor = OWNER
    TestBed.configureTestingModule({
      providers: [
        provideZeroLatencyMocks(),
        { provide: MockAdminService, useValue: { currentAdminId: () => actor } }
      ]
    })
    svc = TestBed.inject(UserAccountsMockService)
  })

  const platform = () =>
    usersSeed().users.filter((u) => u.userType === 'PlatformUser')
  const owners = () =>
    usersSeed().users.filter((u) => u.userType === 'RestaurantOwner')
  const staff = () =>
    usersSeed().users.filter((u) => u.userType === 'RestaurantStaff')
  const plain = (role: string) =>
    platform().find(
      (u) => u.roles.includes(role) && !MOCK_ADMINS.some((a) => a.id === u.id)
    )!
  const changeRole = (id: string, role: PlatformRole) =>
    firstValueFrom(svc.changePlatformRole(id, role))
  const reset = (id: string) => firstValueFrom(svc.resetPassword(id))

  describe('seed', () => {
    it('has exactly one SystemOwner and the three mock admins', () => {
      const owners = platform().filter((u) => u.roles.includes('SystemOwner'))
      expect(owners.map((u) => u.id)).toEqual([OWNER])
      expect(platform().some((u) => u.id === ADMIN)).toBe(true)
      expect(platform().some((u) => u.id === SUPPORT)).toBe(true)
      expect(platform().some((u) => u.roles.includes('SystemAdmin'))).toBe(true)
      expect(platform().some((u) => u.roles.includes('SystemSupport'))).toBe(
        true
      )
    })

    it('gives every owner at least three staff and one owner two restaurants', () => {
      for (const o of owners()) {
        const mine = staff().filter((s) => s.ownerId === o.id)
        expect(mine.length).toBeGreaterThanOrEqual(MIN_STAFF_PER_OWNER)
        expect(
          mine.every((s) =>
            o.ownedRestaurants.some((r) => r.id === s.restaurant?.id)
          )
        ).toBe(true)
      }
      expect(
        owners().filter((o) => o.ownedRestaurants.length === 2)
      ).toHaveLength(1)
    })
  })

  describe('getOwner', () => {
    it('returns all his restaurants with plan and no contact data', async () => {
      const multi = owners().find((o) => o.ownedRestaurants.length === 2)!
      const o = await firstValueFrom(svc.getOwner(multi.id))
      expect(o.restaurants).toHaveLength(2)
      expect(o.restaurants.map((r) => r.isPaid)).toEqual(
        multi.ownedRestaurants.map((r) => r.isPaid)
      )
      expect(Object.keys(o).sort()).toEqual([
        'email',
        'id',
        'isBlocked',
        'name',
        'restaurants',
        'roles',
        'signUpDate'
      ])
    })

    it('is 404 for staff, platform users and unknown ids', async () => {
      for (const id of [staff()[0].id, OWNER, 'nope']) {
        const e = await errorOf(firstValueFrom(svc.getOwner(id)))
        expect(e.code).toBe('SuperAdmin.Users.NotFound')
        expect(e.status).toBe(404)
      }
    })
  })

  describe('changePlatformRole', () => {
    it('lets SystemOwner change another platform user role', async () => {
      const target = plain('SystemSupport')
      await changeRole(target.id, 'SystemAdmin')
      expect(target.roles).toEqual(['SystemAdmin'])
    })

    it('lets SystemAdmin and SystemSupport change another user role (team decision)', async () => {
      for (const who of [ADMIN, SUPPORT]) {
        actor = who
        const target = plain('SystemSupport')
        await changeRole(target.id, 'SystemAdmin')
        expect(target.roles).toEqual(['SystemAdmin'])
        await changeRole(target.id, 'SystemSupport')
        expect(target.roles).toEqual(['SystemSupport'])
      }
    })

    it('nobody can change his own role', async () => {
      await changeRole(plain('SystemAdmin').id, 'SystemOwner')
      for (const who of [OWNER, ADMIN, SUPPORT]) {
        actor = who
        const e = await errorOf(changeRole(who, 'SystemSupport'))
        expect(e.code).toBe('SuperAdmin.Users.CannotChangeOwnRole')
        expect(e.status).toBe(409)
      }
    })

    it('SystemSupport cannot demote the last SystemOwner', async () => {
      actor = SUPPORT
      const e = await errorOf(changeRole(OWNER, 'SystemAdmin'))
      expect(e.code).toBe('SuperAdmin.Users.LastSystemOwner')
      expect(e.status).toBe(409)
    })

    it('refuses an actor without ManagePlatformUsers with 403', async () => {
      const account = MOCK_ADMINS.find((a) => a.id === ADMIN)!
      const saved = account.permissions
      account.permissions = ['PlatformAdministration']
      try {
        actor = ADMIN
        const e = await errorOf(
          changeRole(plain('SystemSupport').id, 'SystemAdmin')
        )
        expect(e.status).toBe(403)
        expect(e.permission).toBe('ManagePlatformUsers')
      } finally {
        account.permissions = saved
      }
    })

    it('LastSystemOwner when the only SystemOwner is demoted, even by himself', async () => {
      const e = await errorOf(changeRole(OWNER, 'SystemAdmin'))
      expect(e.code).toBe('SuperAdmin.Users.LastSystemOwner')
      expect(e.status).toBe(409)
      expect(platform().find((u) => u.id === OWNER)!.roles).toEqual([
        'SystemOwner'
      ])
    })

    it('LastSystemOwner when another user is the only SystemOwner', async () => {
      const other = plain('SystemAdmin')
      other.roles = ['SystemOwner']
      platform().find((u) => u.id === OWNER)!.roles = ['SystemAdmin']
      // The actor keeps ManagePlatformUsers: it comes from the account table.
      const e = await errorOf(changeRole(other.id, 'SystemAdmin'))
      expect(e.code).toBe('SuperAdmin.Users.LastSystemOwner')
      expect(other.roles).toEqual(['SystemOwner'])
    })

    it('CannotChangeOwnRole once another SystemOwner exists', async () => {
      await changeRole(plain('SystemAdmin').id, 'SystemOwner')
      const e = await errorOf(changeRole(OWNER, 'SystemAdmin'))
      expect(e.code).toBe('SuperAdmin.Users.CannotChangeOwnRole')
      expect(e.status).toBe(409)
    })

    it('is 400 for an unknown role', async () => {
      const bad = await errorOf(
        changeRole(plain('SystemAdmin').id, 'Root' as PlatformRole)
      )
      expect(bad.code).toBe('SuperAdmin.Users.InvalidRole')
      expect(bad.status).toBe(400)
      expect(bad.validationErrors?.[0]?.code).toBe('role')
    })

    it('a malformed id is 400 SuperAdmin.Validation.Failed before existence', async () => {
      const e = await errorOf(changeRole('nope', 'SystemAdmin'))
      expect(e.code).toBe('SuperAdmin.Validation.Failed')
      expect(e.status).toBe(400)
    })

    it('is 404 for an unknown id', async () => {
      const missing = await errorOf(
        changeRole('00000000-0000-4000-8000-000000000000', 'SystemAdmin')
      )
      expect(missing.code).toBe('SuperAdmin.Users.NotFound')
      expect(missing.status).toBe(404)
    })

    it('is 400 NotPlatformUser for an owner, staff or customer target', async () => {
      for (const t of [owners()[0], staff()[0]]) {
        const e = await errorOf(changeRole(t.id, 'SystemAdmin'))
        expect(e.code).toBe('SuperAdmin.Users.NotPlatformUser')
        expect(e.status).toBe(400)
      }
      const odd = staff()[1]
      ;(odd as { userType: string }).userType = 'Customer'
      const e = await errorOf(changeRole(odd.id, 'SystemAdmin'))
      expect(e.code).toBe('SuperAdmin.Users.NotPlatformUser')
    })

    it('checks the platform target before the role validity', async () => {
      const e = await errorOf(
        changeRole(owners()[0].id, 'Root' as PlatformRole)
      )
      expect(e.code).toBe('SuperAdmin.Users.NotPlatformUser')
    })

    it('own account with the SAME role is 409, never a no-op 200', async () => {
      await changeRole(plain('SystemAdmin').id, 'SystemOwner')
      for (const [who, role] of [
        [OWNER, 'SystemOwner'],
        [ADMIN, 'SystemAdmin'],
        [SUPPORT, 'SystemSupport']
      ] as const) {
        actor = who
        const e = await errorOf(changeRole(who, role))
        expect(e.code).toBe('SuperAdmin.Users.CannotChangeOwnRole')
        expect(e.status).toBe(409)
      }
    })

    it('the sole SystemOwner changing his own role: same role is CannotChangeOwnRole, a lower role is LastSystemOwner', async () => {
      actor = OWNER
      const same = await errorOf(changeRole(OWNER, 'SystemOwner'))
      expect(same.code).toBe('SuperAdmin.Users.CannotChangeOwnRole')
      expect(same.status).toBe(409)
      for (const lower of ['SystemAdmin', 'SystemSupport'] as const) {
        const e = await errorOf(changeRole(OWNER, lower))
        expect(e.code).toBe('SuperAdmin.Users.LastSystemOwner')
        expect(e.status).toBe(409)
      }
    })

    it('checks the last SystemOwner before the own account', async () => {
      const e = await errorOf(changeRole(OWNER, 'SystemSupport'))
      expect(e.code).toBe('SuperAdmin.Users.LastSystemOwner')
    })

    it('answers 401 for an unknown session', async () => {
      actor = null
      const e = await errorOf(
        changeRole(plain('SystemAdmin').id, 'SystemOwner')
      )
      expect(e.status).toBe(401)
    })
  })

  describe('resetPassword matrix', () => {
    it('SystemOwner and SystemAdmin reset owners and staff', async () => {
      for (const who of [OWNER, ADMIN]) {
        actor = who
        await reset(owners()[0].id)
        await reset(staff()[0].id)
      }
      expect(svc.resets).toHaveLength(4)
      expect(svc.resets[0]).toEqual({ targetId: owners()[0].id, byId: OWNER })
    })

    it('SystemSupport resets owners and staff', async () => {
      actor = SUPPORT
      await reset(owners()[0].id)
      await reset(staff()[0].id)
      expect(svc.resets).toHaveLength(2)
    })

    it('a PlatformUser target is refused for every actor (403 ResetNotAllowed)', async () => {
      for (const who of [OWNER, ADMIN, SUPPORT]) {
        actor = who
        for (const t of [
          plain('SystemAdmin'),
          plain('SystemSupport'),
          ...platform().filter((u) => u.id !== who)
        ]) {
          const e = await errorOf(reset(t.id))
          expect(e.code).toBe('SuperAdmin.Users.ResetNotAllowed')
          expect(e.status).toBe(403)
        }
      }
      expect(svc.resets).toHaveLength(0)
    })

    it('nobody resets himself (409, own account before the matrix)', async () => {
      for (const who of [OWNER, ADMIN, SUPPORT]) {
        actor = who
        const e = await errorOf(reset(who))
        expect(e.code).toBe('SuperAdmin.Users.CannotResetOwnPassword')
        expect(e.status).toBe(409)
      }
      expect(svc.resets).toHaveLength(0)
    })

    it('checks the own account before the matrix', async () => {
      // SystemSupport resetting himself: 409, not the matrix 403.
      actor = SUPPORT
      const e = await errorOf(reset(SUPPORT))
      expect(e.code).toBe('SuperAdmin.Users.CannotResetOwnPassword')
      expect(e.status).toBe(409)
    })

    it('refuses an actor without ManagePlatformUsers with the permission 403', async () => {
      const account = MOCK_ADMINS.find((a) => a.id === SUPPORT)!
      const saved = account.permissions
      account.permissions = ['PlatformAdministration']
      try {
        actor = SUPPORT
        const e = await errorOf(reset(owners()[0].id))
        expect(e.status).toBe(403)
        expect(e.permission).toBe('ManagePlatformUsers')
        expect(e.code).not.toBe('SuperAdmin.Users.ResetNotAllowed')
        // The permission comes before existence and own account.
        expect((await errorOf(reset('nope'))).status).toBe(403)
        expect((await errorOf(reset(SUPPORT))).permission).toBe(
          'ManagePlatformUsers'
        )
        expect(svc.resets).toHaveLength(0)
      } finally {
        account.permissions = saved
      }
    })

    it('answers the matrix refusal as a Result body, unlike the permission 403', async () => {
      actor = OWNER
      const e = await errorOf(reset(plain('SystemAdmin').id))
      expect(e.status).toBe(403)
      expect(e.code).toBe('SuperAdmin.Users.ResetNotAllowed')
      expect(e.permission).toBeUndefined()
    })

    it('refuses an unknown user type and an unknown id', async () => {
      const odd = staff()[0]
      ;(odd as { userType: string }).userType = 'Customer'
      const oddErr = await errorOf(reset(odd.id))
      expect(oddErr.code).toBe('SuperAdmin.Users.ResetNotAllowed')
      expect(oddErr.status).toBe(403)
      const missing = await errorOf(
        reset('00000000-0000-4000-8000-000000000000')
      )
      expect(missing.code).toBe('SuperAdmin.Users.NotFound')
      expect(missing.status).toBe(404)
    })

    it('a malformed id is 400 SuperAdmin.Validation.Failed before existence', async () => {
      const e = await errorOf(reset('nope'))
      expect(e.code).toBe('SuperAdmin.Validation.Failed')
      expect(e.status).toBe(400)
    })

    it('a user without an identity account is 409 NoIdentityAccount, after the matrix', async () => {
      const noAccount = staff().find((u) => u.hasIdentityAccount === false)!
      expect(noAccount).toBeDefined()
      const e = await errorOf(reset(noAccount.id))
      expect(e.code).toBe('SuperAdmin.Users.NoIdentityAccount')
      expect(e.status).toBe(409)
      expect(svc.resets).toHaveLength(0)
      // The matrix comes first: a platform target stays 403.
      const matrix = await errorOf(reset(plain('SystemAdmin').id))
      expect(matrix.code).toBe('SuperAdmin.Users.ResetNotAllowed')
    })

    it('an owner without an identity account is also 409 NoIdentityAccount', async () => {
      const noAccount = owners().find((u) => u.hasIdentityAccount === false)!
      expect(noAccount).toBeDefined()
      expect(noAccount.userType).toBe('RestaurantOwner')
      expect(noAccount.id).not.toBe(owners()[0].id)
      const e = await errorOf(reset(noAccount.id))
      expect(e.code).toBe('SuperAdmin.Users.NoIdentityAccount')
      expect(e.status).toBe(409)
      expect(svc.resets).toHaveLength(0)
    })

    it('answers 503 (code 503) while sa.mock.resetEmailFail is set and audits nothing', async () => {
      mockStore<unknown>('resetEmailFail').set(true)
      const e = await errorOf(reset(owners()[0].id))
      expect(e.status).toBe(503)
      expect(e.code).toBe('503')
      expect(svc.resets).toHaveLength(0)
      // NoIdentityAccount comes before the send.
      const noAccount = staff().find((u) => u.hasIdentityAccount === false)!
      expect((await errorOf(reset(noAccount.id))).code).toBe(
        'SuperAdmin.Users.NoIdentityAccount'
      )
      mockStore<unknown>('resetEmailFail').set(false)
      await reset(owners()[0].id)
      expect(svc.resets).toHaveLength(1)
    })
  })
})
