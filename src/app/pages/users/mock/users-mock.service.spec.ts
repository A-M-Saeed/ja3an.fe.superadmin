import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { SA_MOCK_LATENCY } from '@core/mocks/mock-latency'
import { mockToday } from '@core/mocks/mock-range'
import { mockStore } from '@core/mocks/mock-store'
import { RESTAURANTS_SEED } from '@core/mocks/seed/restaurants-seed'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
import { installMockStateReset } from '@core/mocks/testing/reset-mock-state'
import { addDays, cairoDateOf } from '@core/time/cairo-time'
import { UserRow, UsersQuery, UserType } from '../users-api.types'
import {
  BLOCKED_USER_NAME,
  HR_USER_NAME,
  MULTI_ROLE_USER_NAME,
  MULTI_ROLE_USER_ROLES,
  PLATFORM_USER_COUNT,
  USERS_SEED_TOTAL,
  usersSeed
} from './users-mock.data'
import {
  MAX_Q_LENGTH,
  PLAN_SUMMARY_DELAY_MS,
  restaurantsOf,
  UsersMockService
} from './users-mock.service'

const errorOf = async (p: Promise<unknown>): Promise<ApiError> => {
  try {
    await p
  } catch (e) {
    return e as ApiError
  }
  throw new Error('expected a failure')
}

describe('UsersMockService', () => {
  installMockStateReset()
  let svc: UsersMockService
  let today: string

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZeroLatencyMocks()] })
    svc = TestBed.inject(UsersMockService)
    today = mockToday()
  })

  const search = (over: Partial<UsersQuery> = {}) =>
    firstValueFrom(svc.search({ pageNumber: 1, pageSize: 50, ...over }))
  const all = async (over: Partial<UsersQuery> = {}): Promise<UserRow[]> => {
    const rows: UserRow[] = []
    for (let n = 1; ; n++) {
      const page = await search({ ...over, pageNumber: n, pageSize: 50 })
      rows.push(...page.items)
      if (rows.length >= page.totalCount) return rows
    }
  }

  describe('seed', () => {
    it('has about 300 deterministic users and no customer rows', async () => {
      const rows = await all()
      expect(rows).toHaveLength(USERS_SEED_TOTAL)
      expect(await all()).toEqual(rows)
      const types = new Set(usersSeed().users.map((u) => u.userType))
      expect([...types].sort()).toEqual([
        'PlatformUser',
        'RestaurantOwner',
        'RestaurantStaff'
      ])
      expect(rows.some((r) => r.roles.some((c) => /customer/i.test(c)))).toBe(
        false
      )
    })

    it('exposes no forbidden fields', async () => {
      const rows = await all()
      const forbidden =
        /phone|mobile|national|pin|lastlogin|last_login|usage|password|token|ip/i
      const keys = new Set(rows.flatMap((r) => Object.keys(r)))
      expect([...keys].filter((k) => forbidden.test(k))).toEqual([])
      expect([...keys].sort()).toEqual([
        'email',
        'id',
        'isBlocked',
        'name',
        'restaurantCount',
        'restaurantId',
        'restaurantNameAr',
        'restaurantNameEn',
        'roles',
        'signUpDate'
      ])
    })

    it('keeps null name, email and signUpDate as null', async () => {
      const rows = await all()
      expect(rows.some((r) => r.name === null)).toBe(true)
      expect(rows.some((r) => r.email === null)).toBe(true)
      expect(rows.some((r) => r.signUpDate === null)).toBe(true)
    })

    it('holds the multi-role, HR and blocked users', async () => {
      const rows = await all()
      const multi = rows.find((r) => r.name === MULTI_ROLE_USER_NAME)
      expect(multi?.roles).toEqual(MULTI_ROLE_USER_ROLES)
      expect(multi?.roles).toHaveLength(3)
      const hr = await all({ roles: ['RestaurantHR'] })
      expect(hr.some((r) => r.name === HR_USER_NAME)).toBe(true)
      expect(hr.some((r) => r.name === MULTI_ROLE_USER_NAME)).toBe(true)
      expect(rows.find((r) => r.name === BLOCKED_USER_NAME)?.isBlocked).toBe(
        true
      )
    })

    it('platform users have a null restaurant', async () => {
      const platform = await all({ userType: 'PlatformUser' })
      expect(platform).toHaveLength(PLATFORM_USER_COUNT)
      for (const r of platform) {
        expect(r.restaurantId).toBeNull()
        expect(r.restaurantNameAr).toBeNull()
        expect(r.restaurantNameEn).toBeNull()
      }
      const others = (await all()).filter((r) => r.restaurantId !== null)
      expect(others.length).toBe(USERS_SEED_TOTAL - PLATFORM_USER_COUNT)
    })
  })

  describe('getSummary and getSignUps', () => {
    const range = (): { from: string; to: string } => ({
      from: addDays(today, -29),
      to: today
    })

    it('counts the four groups (customers as an aggregate only)', async () => {
      const { from, to } = range()
      const s = await firstValueFrom(svc.getSummary(from, to))
      const seed = usersSeed()
      expect(s.from).toBe(from)
      expect(s.to).toBe(to)
      expect(s.counts.restaurantOwners).toBe(RESTAURANTS_SEED.length - 1)
      expect(s.counts.platformUsers).toBe(PLATFORM_USER_COUNT)
      expect(
        s.counts.restaurantOwners +
          s.counts.restaurantStaff +
          s.counts.platformUsers
      ).toBe(seed.users.length)
      expect(s.counts.customerAccounts).toBeGreaterThan(
        s.counts.restaurantStaff
      )
      expect(s.newSignUps).toBeGreaterThan(0)
    })

    it('does not count a null sign-up date', async () => {
      const seed = usersSeed()
      const from = addDays(today, -364)
      const s = await firstValueFrom(svc.getSummary(from, today))
      const datedUsers = seed.users.filter(
        (u) => u.signUpDaysAgo !== null && u.signUpDaysAgo <= 364
      )
      const customers = [...seed.customerSignUpsByDay]
        .filter(([day]) => day >= from)
        .reduce((a, [, n]) => a + n, 0)
      expect(s.newSignUps).toBe(datedUsers.length + customers)
    })

    it.each([
      ['day', 29],
      ['week', 89],
      ['month', 364]
    ])('sign-ups sum equals newSignUps (%s)', async (granularity, back) => {
      const from = addDays(today, -back)
      const series = await firstValueFrom(svc.getSignUps(from, today))
      const summary = await firstValueFrom(svc.getSummary(from, today))
      expect(series.granularity).toBe(granularity)
      expect(series.points.reduce((a, p) => a + p.count, 0)).toBe(
        summary.newSignUps
      )
    })

    it('clamps the first bucket, starts weeks on Saturday, ascending', async () => {
      const from = addDays(today, -89)
      const { points, granularity } = await firstValueFrom(
        svc.getSignUps(from, today)
      )
      expect(granularity).toBe('week')
      expect(points[0].date).toBe(from)
      const dates = points.map((p) => p.date)
      expect([...dates].sort()).toEqual(dates)
      for (const d of dates.slice(1)) {
        const [y, m, day] = d.split('-').map(Number)
        expect(new Date(Date.UTC(y, m - 1, day)).getUTCDay()).toBe(6)
      }
    })

    it('uses the first of the month for month buckets', async () => {
      const from = addDays(today, -364)
      const { points } = await firstValueFrom(svc.getSignUps(from, today))
      expect(points[0].date).toBe(from)
      for (const p of points.slice(1)) expect(p.date.endsWith('-01')).toBe(true)
    })

    it('zero-fills the day buckets', async () => {
      const { from, to } = range()
      const { points } = await firstValueFrom(svc.getSignUps(from, to))
      expect(points).toHaveLength(30)
    })

    it('validates the range', async () => {
      expect(
        (
          await errorOf(
            firstValueFrom(svc.getSummary(today, addDays(today, -1)))
          )
        ).code
      ).toBe('SuperAdmin.Range.Invalid')
      expect(
        (
          await errorOf(
            firstValueFrom(svc.getSignUps(today, addDays(today, 1)))
          )
        ).code
      ).toBe('SuperAdmin.Range.FutureDate')
    })
  })

  describe('getPlanSummary', () => {
    it('paid + free equals owners + staff, by the restaurant plan', async () => {
      const plan = await firstValueFrom(svc.getPlanSummary())
      const s = await firstValueFrom(svc.getSummary(today, today))
      expect(plan.paidRestaurantUsers + plan.freeRestaurantUsers).toBe(
        s.counts.restaurantOwners + s.counts.restaurantStaff
      )
      const paid = usersSeed().users.filter((u) =>
        restaurantsOf(u).some((r) => r.isPaid)
      )
      expect(plan.paidRestaurantUsers).toBe(paid.length)
      expect(plan.asOf).toMatch(/\+02:00$/)
      expect(cairoDateOf(plan.asOf)).toBe(today)
    })

    it('fails with 500 while sa.mock.planSummaryFail is set, other cards unaffected', async () => {
      mockStore<unknown>('planSummaryFail').set(true)
      const e = await errorOf(firstValueFrom(svc.getPlanSummary()))
      expect(e.status).toBe(500)
      await expect(
        firstValueFrom(svc.getSummary(today, today))
      ).resolves.toBeDefined()
      await expect(search()).resolves.toBeDefined()
    })

    it('keeps the 401 and 403 semantics', async () => {
      mockStore<unknown>('forbidden').set(true)
      expect((await errorOf(firstValueFrom(svc.getPlanSummary()))).status).toBe(
        403
      )
    })
  })

  describe('slow path latency', () => {
    afterEach(() => jest.useRealTimers())

    it('takes PLAN_SUMMARY_DELAY_MS when latency is non-zero', async () => {
      TestBed.resetTestingModule()
      TestBed.configureTestingModule({
        providers: [{ provide: SA_MOCK_LATENCY, useValue: () => 300 }]
      })
      const slow = TestBed.inject(UsersMockService)
      jest.useFakeTimers()
      let plan = false
      let paid = false
      let fast = false
      void firstValueFrom(slow.getPlanSummary()).then(() => (plan = true))
      void firstValueFrom(
        slow.search({ pageNumber: 1, pageSize: 20, plan: 'paid' })
      ).then(() => (paid = true))
      void firstValueFrom(slow.search({ pageNumber: 1, pageSize: 20 })).then(
        () => (fast = true)
      )
      await jest.advanceTimersByTimeAsync(300)
      expect(fast).toBe(true)
      expect(plan).toBe(false)
      expect(paid).toBe(false)
      await jest.advanceTimersByTimeAsync(PLAN_SUMMARY_DELAY_MS - 300)
      expect(plan).toBe(true)
      expect(paid).toBe(true)
    })
  })

  describe('search', () => {
    it('returns the paging shape', async () => {
      const page = await search({ pageNumber: 2, pageSize: 20 })
      expect(page.pageNumber).toBe(2)
      expect(page.pageSize).toBe(20)
      expect(page.totalCount).toBe(USERS_SEED_TOTAL)
      expect(page.items).toHaveLength(20)
      const beyond = await search({ pageNumber: 99, pageSize: 20 })
      expect(beyond.items).toEqual([])
      expect(beyond.totalCount).toBe(USERS_SEED_TOTAL)
    })

    it('rejects a pageSize outside 1..50 with Paging.Invalid', async () => {
      for (const pageSize of [0, 51, 100]) {
        const e = await errorOf(search({ pageSize }))
        expect(e.code).toBe('SuperAdmin.Paging.Invalid')
        expect(e.status).toBe(400)
      }
      expect((await search({ pageSize: 50 })).items).toHaveLength(50)
    })

    it('rejects pageNumber < 1 with Paging.Invalid', async () => {
      const e = await errorOf(search({ pageNumber: 0 }))
      expect(e.code).toBe('SuperAdmin.Paging.Invalid')
    })

    it('orders by sign-up date descending, nulls last, then id', async () => {
      const rows = await all()
      const dated = rows.filter((r) => r.signUpDate !== null)
      const nulls = rows.filter((r) => r.signUpDate === null)
      expect(rows.slice(0, dated.length)).toEqual(dated)
      expect(rows.slice(dated.length)).toEqual(nulls)
      for (let i = 1; i < dated.length; i++) {
        expect(
          Date.parse(dated[i - 1].signUpDate!) >=
            Date.parse(dated[i].signUpDate!)
        ).toBe(true)
      }
      const ids = nulls.map((r) => r.id)
      expect([...ids].sort()).toEqual(ids)
      expect(nulls.length).toBeGreaterThan(0)
    })

    it('treats a whitespace-only q as no filter and trims q', async () => {
      expect((await search({ q: '   ' })).totalCount).toBe(USERS_SEED_TOTAL)
      const hit = await search({
        q: `  ${MULTI_ROLE_USER_NAME.toUpperCase()}  `
      })
      expect(hit.items.map((r) => r.name)).toContain(MULTI_ROLE_USER_NAME)
    })

    it('rejects a q over 100 characters', async () => {
      const e = await errorOf(search({ q: 'a'.repeat(MAX_Q_LENGTH + 1) }))
      expect(e.code).toBe('SuperAdmin.Validation.Failed')
      await expect(
        search({ q: 'a'.repeat(MAX_Q_LENGTH) })
      ).resolves.toBeDefined()
    })

    it('matches name and email, Arabic-normalised', async () => {
      const byEmail = await search({ q: 'mona@alsham' })
      expect(byEmail.items.map((r) => r.name)).toEqual([MULTI_ROLE_USER_NAME])
      // alef variants, tashkeel and ta marbuta fold: "احمد حسن"
      const ar = await all({ q: 'اَحْمد' })
      expect(ar.length).toBeGreaterThan(0)
      expect(ar.every((r) => r.name?.includes('أحمد'))).toBe(true)
      const folded = await all({ q: 'ياسمين' })
      expect(folded.length).toBeGreaterThan(0)
    })

    it('filters by user type and rejects other values', async () => {
      const owners = await all({ userType: 'RestaurantOwner' })
      // The owner of the first restaurant also owns the fourth.
      expect(owners).toHaveLength(RESTAURANTS_SEED.length - 1)
      expect(owners.every((r) => r.roles.includes('RestaurantOwner'))).toBe(
        true
      )
      for (const bad of ['Customer', 'Admin']) {
        const e = await errorOf(search({ userType: bad as UserType }))
        expect(e.code).toBe('SuperAdmin.Users.InvalidUserType')
      }
    })

    it('filters by role (any of, among others)', async () => {
      const rows = await all({ roles: ['BranchManager', 'SystemOwner'] })
      expect(rows.length).toBeGreaterThan(0)
      expect(
        rows.every(
          (r) =>
            r.roles.includes('BranchManager') || r.roles.includes('SystemOwner')
        )
      ).toBe(true)
      expect((await all({ roles: ['Nope'] })).length).toBe(0)
    })

    it('filters by restaurant; unknown id is 404', async () => {
      const r = RESTAURANTS_SEED[0]
      const rows = await all({ restaurantId: r.id })
      expect(rows.length).toBeGreaterThan(1)
      expect(rows.every((x) => x.restaurantId === r.id)).toBe(true)
      const e = await errorOf(
        search({ restaurantId: '00000000-0000-4000-8000-000000000000' })
      )
      expect(e.status).toBe(404)
      expect(e.code).toBe('Restaurant.NotFound')
      expect((await errorOf(search({ restaurantId: 'not-a-guid' }))).code).toBe(
        'SuperAdmin.Validation.Failed'
      )
    })

    it('an owner with one paid and one free restaurant counts once, as paid', async () => {
      const mixed = usersSeed().users.find(
        (u) =>
          u.ownedRestaurants.some((r) => r.isPaid) &&
          u.ownedRestaurants.some((r) => !r.isPaid)
      )!
      expect(mixed).toBeDefined()
      const ownerIds = async (plan: 'paid' | 'free') =>
        (await all({ userType: 'RestaurantOwner', plan })).map((r) => r.id)
      expect(await ownerIds('paid')).toContain(mixed.id)
      expect(await ownerIds('free')).not.toContain(mixed.id)
      const plan = await firstValueFrom(svc.getPlanSummary())
      const paidUsers = (await all({ plan: 'paid' })).length
      expect(plan.paidRestaurantUsers).toBe(paidUsers)
    })

    it('restaurantCount is always set for owners and absent otherwise', async () => {
      for (const r of await all({ userType: 'RestaurantOwner' })) {
        expect(r.restaurantCount).toBeGreaterThanOrEqual(1)
      }
      for (const r of await all({ userType: 'RestaurantStaff' })) {
        expect(r.restaurantCount).toBeUndefined()
      }
      const one = (await all({ userType: 'RestaurantOwner' })).find(
        (r) => r.restaurantCount === 1
      )
      expect(one).toBeDefined()
    })

    it('filters by plan through the restaurant, excluding platform users', async () => {
      const paid = await all({ plan: 'paid' })
      const free = await all({ plan: 'free' })
      expect(paid.length + free.length).toBe(
        USERS_SEED_TOTAL - PLATFORM_USER_COUNT
      )
      const isPaid = new Map(RESTAURANTS_SEED.map((r) => [r.id, r.isPaid]))
      expect(paid.every((r) => isPaid.get(r.restaurantId!) === true)).toBe(true)
      expect(free.every((r) => isPaid.get(r.restaurantId!) === false)).toBe(
        true
      )
      const bad = await errorOf(search({ plan: 'gold' as 'paid' }))
      expect(bad.code).toBe('SuperAdmin.Validation.Failed')
    })

    it('the plan filter fails while sa.mock.planSummaryFail is set', async () => {
      mockStore<unknown>('planSummaryFail').set(true)
      expect((await errorOf(search({ plan: 'paid' }))).status).toBe(500)
      await expect(search()).resolves.toBeDefined()
    })

    it('filters by sign-up range; a null date never matches', async () => {
      const from = addDays(today, -399)
      const rows = await all({ signedUpFrom: from, signedUpTo: today })
      const everyone = await all()
      expect(rows.every((r) => r.signUpDate !== null)).toBe(true)
      expect(rows.length).toBe(
        everyone.filter((r) => r.signUpDate !== null).length
      )
      const narrow = await all({
        signedUpFrom: addDays(today, -9),
        signedUpTo: addDays(today, -9)
      })
      expect(narrow.map((r) => r.name)).toContain(MULTI_ROLE_USER_NAME)
      for (const r of narrow) {
        expect(cairoDateOf(r.signUpDate!)).toBe(addDays(today, -9))
      }
    })

    it('validates the sign-up range', async () => {
      const one = await errorOf(search({ signedUpFrom: today }))
      expect(one.code).toBe('SuperAdmin.Validation.Failed')
      const other = await errorOf(search({ signedUpTo: today }))
      expect(other.code).toBe('SuperAdmin.Validation.Failed')
      const inverted = await errorOf(
        search({ signedUpFrom: today, signedUpTo: addDays(today, -1) })
      )
      expect(inverted.code).toBe('SuperAdmin.Range.Invalid')
      const future = await errorOf(
        search({ signedUpFrom: today, signedUpTo: addDays(today, 1) })
      )
      expect(future.code).toBe('SuperAdmin.Range.FutureDate')
      // no 366-day cap
      await expect(
        search({ signedUpFrom: addDays(today, -800), signedUpTo: today })
      ).resolves.toBeDefined()
    })

    it('filters by isBlocked and combines filters with AND', async () => {
      const blocked = await all({ isBlocked: true })
      const active = await all({ isBlocked: false })
      expect(blocked.length).toBeGreaterThan(0)
      expect(blocked.every((r) => r.isBlocked)).toBe(true)
      expect(blocked.length + active.length).toBe(USERS_SEED_TOTAL)
      const combo = await all({
        isBlocked: true,
        userType: 'RestaurantStaff',
        roles: ['RestaurantWaiter']
      })
      expect(combo.map((r) => r.name)).toContain(BLOCKED_USER_NAME)
      expect(combo.every((r) => r.isBlocked)).toBe(true)
    })

    it('keeps the 401 semantics', async () => {
      mockStore<unknown>('unauthenticated').set(true)
      expect((await errorOf(search())).status).toBe(401)
    })

    describe('ownerId (staff of one owner)', () => {
      const owners = () =>
        usersSeed().users.filter((u) => u.userType === 'RestaurantOwner')

      it('lists only the staff under that owner, at least three each', async () => {
        for (const o of owners()) {
          const rows = await all({ ownerId: o.id, userType: 'RestaurantStaff' })
          expect(rows.length).toBeGreaterThanOrEqual(3)
          const mine = new Set(o.ownedRestaurants.map((r) => r.id))
          expect(rows.every((r) => mine.has(r.restaurantId ?? ''))).toBe(true)
        }
      })

      it('covers both restaurants of the owner with two restaurants', async () => {
        const multi = owners().find((o) => o.ownedRestaurants.length === 2)!
        const rows = await all({ ownerId: multi.id })
        expect(rows.every((r) => r.roles[0] !== 'RestaurantOwner')).toBe(true)
        const o = (
          await all({
            userType: 'RestaurantOwner',
            restaurantId: multi.ownedRestaurants[1].id
          })
        )[0]
        expect(o.id).toBe(multi.id)
        expect(o.restaurantCount).toBe(2)
      })

      it('rejects a malformed id (400) and an unknown owner (404)', async () => {
        const bad = await errorOf(search({ ownerId: 'x' }))
        expect(bad.status).toBe(400)
        const missing = await errorOf(
          search({ ownerId: '00000000-0000-4000-8000-000000000000' })
        )
        expect(missing.code).toBe('SuperAdmin.Users.NotFound')
        expect(missing.status).toBe(404)
      })

      it('lists platform users for userType=PlatformUser', async () => {
        const rows = await all({ userType: 'PlatformUser' })
        expect(rows).toHaveLength(PLATFORM_USER_COUNT)
        expect(rows.every((r) => r.restaurantId === null)).toBe(true)
        expect(
          rows.filter((r) => r.roles.includes('SystemOwner'))
        ).toHaveLength(1)
      })
    })
  })
})
