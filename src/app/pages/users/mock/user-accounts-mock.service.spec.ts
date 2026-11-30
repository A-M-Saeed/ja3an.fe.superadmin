import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { MOCK_ADMINS } from '@core/auth/mock/auth-mock.data'
import type { PlatformRole } from '@core/auth/roles'
import { ApiError } from '@core/http/api-error'
import { MockAdminService } from '@core/mocks/dev/mock-admin.service'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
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

    it('refuses SystemAdmin and SystemSupport (no ManagePlatformUsers) with 403', async () => {
      const target = plain('SystemSupport')
      for (const who of [ADMIN, SUPPORT]) {
        actor = who
        const e = await errorOf(changeRole(target.id, 'SystemOwner'))
        expect(e.status).toBe(403)
        expect(e.permission).toBe('ManagePlatformUsers')
      }
      expect(target.roles).toEqual(['SystemSupport'])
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

    it('is 400 for an unknown role and 404 for a non platform user', async () => {
      const bad = await errorOf(
        changeRole(plain('SystemAdmin').id, 'Root' as PlatformRole)
      )
      expect(bad.code).toBe('SuperAdmin.Users.InvalidRole')
      expect(bad.status).toBe(400)
      const missing = await errorOf(changeRole(owners()[0].id, 'SystemAdmin'))
      expect(missing.code).toBe('SuperAdmin.Users.NotFound')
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
    it('SystemOwner and SystemAdmin reset owners, staff and platform users', async () => {
      for (const who of [OWNER, ADMIN]) {
        actor = who
        await reset(owners()[0].id)
        await reset(staff()[0].id)
        await reset(plain('SystemSupport').id)
      }
      expect(svc.resets).toHaveLength(6)
      expect(svc.resets[0]).toEqual({ targetId: owners()[0].id, byId: OWNER })
    })

    it('SystemSupport resets owners and staff, never platform users', async () => {
      actor = SUPPORT
      await reset(owners()[0].id)
      await reset(staff()[0].id)
      for (const t of [plain('SystemAdmin'), platform()[0]]) {
        const e = await errorOf(reset(t.id))
        expect(e.code).toBe('SuperAdmin.Users.ResetNotAllowed')
        expect(e.status).toBe(403)
      }
      expect(svc.resets).toHaveLength(2)
    })

    it('nobody resets himself', async () => {
      for (const who of [OWNER, ADMIN, SUPPORT]) {
        actor = who
        const e = await errorOf(reset(who))
        expect(e.code).toBe('SuperAdmin.Users.CannotResetOwnPassword')
        expect(e.status).toBe(409)
      }
      expect(svc.resets).toHaveLength(0)
    })

    it('refuses an unknown user type and an unknown id', async () => {
      const odd = staff()[0]
      ;(odd as { userType: string }).userType = 'Customer'
      const oddErr = await errorOf(reset(odd.id))
      expect(oddErr.code).toBe('SuperAdmin.Users.ResetNotAllowed')
      expect(oddErr.status).toBe(403)
      const missing = await errorOf(reset('nope'))
      expect(missing.code).toBe('SuperAdmin.Users.NotFound')
    })
  })
})
