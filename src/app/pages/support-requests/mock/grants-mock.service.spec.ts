import { signal } from '@angular/core'
import { Router } from '@angular/router'
import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { AuthService } from '@core/auth/auth.service'
import { MOCK_ADMINS } from '@core/auth/mock/auth-mock.data'
import { ApiError } from '@core/http/api-error'
import { MockAdminService } from '@core/mocks/dev/mock-admin.service'
import {
  mockDevActions,
  resetMockDevActions
} from '@core/mocks/dev/mock-dev-actions'
import { mockNow, shiftMockClock } from '@core/mocks/mock-clock'
import { mockStore } from '@core/mocks/mock-store'
import { RESTAURANTS_SEED } from '@core/mocks/seed/restaurants-seed'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
import { installMockStateReset } from '@core/mocks/testing/reset-mock-state'
import { NotificationsMockRealtime } from '@core/notifications/mock/notifications-mock-realtime'
import {
  SEEDED_EXPIRING_NOTIFIED_GRANT_IDS,
  StoredNotification,
  seedInboxFor
} from '@core/notifications/mock/notifications-mock.data'
import { NOTIFICATION_CATEGORY } from '@core/notifications/notifications-api.types'
import { LanguageService } from '@core/transloco/language.service'
import { HOUR_MS, VALIDITY_MS, tabCounts, tableOf } from '../grant-rules'
import {
  CHANGES_PAGE_SIZE,
  Grant,
  GrantListItem,
  GrantTab
} from '../support-requests-api.types'
import {
  DONE_SEED_CHANGE_COUNT,
  GRANT_IDS,
  MOCK_ADMIN_A,
  MOCK_ADMIN_B,
  MOCK_ADMIN_C,
  buildGrantsSeed,
  loadChanges,
  loadGrants,
  pickDemoRestaurant
} from './grants-mock.data'
import { GrantsMockService } from './grants-mock.service'
import { SIMULATE_TAKEOVER_ACTION_ID } from './grants-mock.simulate-takeover'

const DAY = 24 * HOUR_MS
const MIN = 60_000

const errorOf = async (p: Promise<unknown>): Promise<ApiError> => {
  try {
    await p
  } catch (e) {
    return e as ApiError
  }
  throw new Error('expected a failure')
}

describe('GrantsMockService (reads)', () => {
  installMockStateReset()
  let svc: GrantsMockService
  const caller = signal<string | null>(MOCK_ADMIN_A.id)

  beforeEach(() => {
    caller.set(MOCK_ADMIN_A.id)
    TestBed.configureTestingModule({
      providers: [
        provideZeroLatencyMocks(),
        { provide: MockAdminService, useValue: { currentAdminId: caller } }
      ]
    })
    svc = TestBed.inject(GrantsMockService)
  })

  const getNew = () => firstValueFrom(svc.getNew())
  const getAll = (
    q: { tab?: GrantTab; pageNumber?: number; pageSize?: number } = {}
  ) => firstValueFrom(svc.getAll({ pageSize: 50, ...q }))
  const detail = (id: string) => firstValueFrom(svc.getGrant(id))
  const changes = (id: string, n?: number, size?: number) =>
    firstValueFrom(svc.getChanges(id, n, size))
  const idsOf = (items: GrantListItem[]): string[] => items.map((i) => i.id)

  describe('seed', () => {
    it('has every status and age band', async () => {
      const now = mockNow()
      const grants = loadGrants()
      const byId = (id: string) => grants.find((g) => g.id === id)!
      const age = (id: string) => now - byId(id).createdAtMs
      expect(Math.abs(age(GRANT_IDS.new2Hours) - 2 * HOUR_MS)).toBeLessThan(
        1000
      )
      expect(age(GRANT_IDS.new2Days)).toBeCloseTo(2.3 * DAY, -2)
      expect(age(GRANT_IDS.urgent)).toBeCloseTo(6.2 * DAY, -2)
      expect(age(GRANT_IDS.new3Days)).toBeCloseTo(3.5 * DAY, -2)
      expect(byId(GRANT_IDS.inProgressA).holder?.id).toBe(MOCK_ADMIN_A.id)
      expect(byId(GRANT_IDS.inProgressB).holder?.id).toBe(MOCK_ADMIN_B.id)
      expect(byId(GRANT_IDS.done).status).toBe('Done')
      expect(now).toBeGreaterThanOrEqual(byId(GRANT_IDS.expired).expiresAtMs)
      expect(byId(GRANT_IDS.lapsedSubscription).status).toBe('New')
      // boundary seeds 2 minutes before each boundary
      expect(age(GRANT_IDS.boundaryRed)).toBeCloseTo(6 * DAY - 2 * MIN, -3)
      expect(age(GRANT_IDS.boundaryLeavesTable)).toBeCloseTo(
        3 * DAY - 2 * MIN,
        -3
      )
      expect(age(GRANT_IDS.boundaryExpires)).toBeCloseTo(7 * DAY - 2 * MIN, -3)
    })

    it('presets expiringNotified for the seeded urgent grant only', () => {
      const flagged = loadGrants()
        .filter((g) => g.expiringNotified)
        .map((g) => g.id)
      expect(flagged).toEqual([...SEEDED_EXPIRING_NOTIFIED_GRANT_IDS])
    })

    it('seeds a restaurant with two open grants', () => {
      const now = mockNow()
      const open = loadGrants().filter(
        (g) => g.status !== 'Done' && now < g.expiresAtMs
      )
      const counts = new Map<string, number>()
      for (const g of open) {
        counts.set(g.restaurantId, (counts.get(g.restaurantId) ?? 0) + 1)
      }
      expect(Math.max(...counts.values())).toBeGreaterThanOrEqual(2)
    })

    it('seeds every complaint type', () => {
      const types = new Set(loadGrants().map((g) => g.complainType))
      expect(types).toEqual(new Set(['suggestion', 'complaint', 'support']))
    })

    it('picks an active restaurant for the demo timer', () => {
      const picked = pickDemoRestaurant()
      expect(picked).toBeDefined()
      expect(picked!.isActive).toBe(true)
      expect(RESTAURANTS_SEED).toContain(picked)
    })

    it('is persisted in sa.mock.grants and buildGrantsSeed is deterministic in shape', () => {
      loadGrants()
      expect(mockStore('grants').get()).not.toBeNull()
      const a = buildGrantsSeed(1_000_000_000_000)
      const b = buildGrantsSeed(1_000_000_000_000)
      expect(a.grants).toEqual(b.grants)
    })

    it('has messages in Arabic and in English and a version on each grant', () => {
      const grants = loadGrants()
      expect(grants.some((g) => /[\u0600-\u06FF]/.test(g.message))).toBe(true)
      expect(grants.some((g) => /^[A-Za-z]/.test(g.message))).toBe(true)
      expect(grants.every((g) => g.version >= 1)).toBe(true)
    })
  })

  describe('complainType on the wire', () => {
    it('is on list items and on the detail, from the stored grant', async () => {
      const items = (await getNew()).items
      expect(items.every((i) => i.complainType)).toBe(true)
      const d = await detail(GRANT_IDS.urgent)
      expect(d.complainType).toBe('complaint')
    })
  })

  describe('getNew', () => {
    it('returns only Table 1 members, newest first, with serverNow', async () => {
      const res = await getNew()
      expect(Date.parse(res.serverNow)).toBeCloseTo(mockNow(), -3)
      const now = mockNow()
      for (const g of loadGrants()) {
        const inList = idsOf(res.items).includes(g.id)
        const t1 =
          tableOf(
            {
              id: g.id,
              createdAt: g.createdAtMs,
              expiresAt: g.expiresAtMs,
              status: g.status
            },
            now
          ) === 'new'
        expect(inList).toBe(t1)
      }
      const created = res.items.map((i) => Date.parse(i.createdAt))
      expect(created).toEqual([...created].sort((a, b) => b - a))
      expect(idsOf(res.items)).toContain(GRANT_IDS.new2Hours)
      expect(idsOf(res.items)).not.toContain(GRANT_IDS.new3Days)
    })

    it('items carry the flat restaurant fields, holder and version', async () => {
      const res = await getNew()
      const prog = res.items.find((i) => i.id === GRANT_IDS.inProgressA)!
      expect(prog.restaurantNameEn).toBe('Falafel House')
      expect(prog.restaurantId).toBeTruthy()
      expect(prog.holder).toEqual({
        id: MOCK_ADMIN_A.id,
        name: MOCK_ADMIN_A.name
      })
      expect(prog.status).toBe('InProgress')
      const fresh = res.items.find((i) => i.id === GRANT_IDS.new2Hours)!
      expect(fresh.holder).toBeNull()
      expect(fresh.status).toBe('New')
      expect(fresh.isUrgent).toBe(false)
    })

    it('the 3 days minus 2 min seed is in Table 1 and leaves it after a shift', async () => {
      expect(idsOf((await getNew()).items)).toContain(
        GRANT_IDS.boundaryLeavesTable
      )
      shiftMockClock(3 * MIN)
      expect(idsOf((await getNew()).items)).not.toContain(
        GRANT_IDS.boundaryLeavesTable
      )
      expect(idsOf((await getAll()).items)).toContain(
        GRANT_IDS.boundaryLeavesTable
      )
    })
  })

  describe('getAll', () => {
    it('returns Table 2 members in the rules order', async () => {
      const res = await getAll()
      const ids = idsOf(res.items)
      expect(ids).not.toContain(GRANT_IDS.new2Hours)
      expect(ids).not.toContain(GRANT_IDS.inProgressA)
      const rank = (i: GrantListItem): number =>
        i.status === 'Done'
          ? 4
          : i.status === 'Expired'
            ? 1
            : i.isUrgent
              ? 0
              : i.status === 'New'
                ? 2
                : 3
      const ranks = res.items.map(rank)
      expect(ranks).toEqual([...ranks].sort((a, b) => a - b))
      expect(res.items[0].id).toBe(GRANT_IDS.boundaryExpires)
      // red group: soonest expiry first
      const reds = res.items.filter((i) => i.isUrgent)
      const expiries = reds.map((i) => Date.parse(i.expiresAt))
      expect(expiries).toEqual([...expiries].sort((a, b) => a - b))
      expect(res.items.at(-1)!.status).toBe('Done')
    })

    it('Done grants are in Table 2 even when created under 72 h ago', async () => {
      expect(idsOf((await getAll()).items)).toContain(GRANT_IDS.doneRecent)
    })

    it('status on the wire is derived: Expired for the seeded expired grant', async () => {
      const item = (await getAll({ tab: 'expired' })).items.find(
        (i) => i.id === GRANT_IDS.expired
      )!
      expect(item.status).toBe('Expired')
      expect(item.isUrgent).toBe(false)
    })

    it('the urgent seed is red with status still New', async () => {
      const item = (await getAll({ tab: 'red' })).items.find(
        (i) => i.id === GRANT_IDS.urgent
      )!
      expect(item.status).toBe('New')
      expect(item.isUrgent).toBe(true)
    })

    it('tabCounts cover Table 2 members only and do not depend on tab or paging', async () => {
      const all = await getAll()
      const now = mockNow()
      const expected = tabCounts(
        loadGrants().map((g) => ({
          id: g.id,
          createdAt: g.createdAtMs,
          expiresAt: g.expiresAtMs,
          status: g.status
        })),
        now
      )
      expect(all.tabCounts).toEqual(expected)
      expect(all.tabCounts.all).toBe(all.totalCount)
      const c = all.tabCounts
      expect(c.all).toBe(c.red + c.expired + c.new + c.inProgress + c.done)
      const newTable = (await getNew()).items.length
      expect(c.all + newTable).toBe(loadGrants().length)
      const onTab = await getAll({ tab: 'done', pageNumber: 1, pageSize: 1 })
      expect(onTab.tabCounts).toEqual(expected)
    })

    it.each<GrantTab>(['red', 'expired', 'new', 'inProgress', 'done'])(
      'tab %s filters the items and sets totalCount to its count',
      async (tab) => {
        const res = await getAll({ tab })
        expect(res.totalCount).toBe(res.tabCounts[tab])
        expect(res.items).toHaveLength(res.tabCounts[tab])
        expect(res.tabCounts[tab]).toBeGreaterThan(0)
      }
    )

    it('pages server side', async () => {
      const full = await getAll({ pageSize: 50 })
      const p1 = await getAll({ pageNumber: 1, pageSize: 3 })
      const p2 = await getAll({ pageNumber: 2, pageSize: 3 })
      expect(p1.items).toHaveLength(3)
      expect(p1.pageNumber).toBe(1)
      expect(p1.pageSize).toBe(3)
      expect(p1.totalCount).toBe(full.totalCount)
      expect(idsOf([...p1.items, ...p2.items])).toEqual(
        idsOf(full.items.slice(0, 6))
      )
      const beyond = await getAll({ pageNumber: 99, pageSize: 3 })
      expect(beyond.items).toEqual([])
      expect(beyond.totalCount).toBe(full.totalCount)
    })

    it('defaults to tab all, page 1, size 20', async () => {
      const res = await firstValueFrom(svc.getAll({}))
      expect(res.pageNumber).toBe(1)
      expect(res.pageSize).toBe(20)
      expect(res.totalCount).toBe(res.tabCounts.all)
    })

    it('pageNumber below 1 gives SuperAdmin.Paging.Invalid', async () => {
      for (const n of [0, -1, 1.5]) {
        const e = await errorOf(getAll({ pageNumber: n }))
        expect(e.status).toBe(400)
        expect(e.code).toBe('SuperAdmin.Paging.Invalid')
      }
    })

    it('a bad tab gives the field error tab, a bad pageSize Paging.Invalid', async () => {
      const tab = await errorOf(getAll({ tab: 'blue' as GrantTab }))
      expect(tab.status).toBe(400)
      expect(tab.code).toBe('tab')
      expect(tab.validationErrors.map((f) => f.code)).toEqual(['tab'])
      for (const size of [0, 51, 2.5]) {
        const e = await errorOf(getAll({ pageSize: size }))
        expect(e.status).toBe(400)
        expect(e.code).toBe('SuperAdmin.Paging.Invalid')
      }
    })

    it('boundary seed about to turn red moves to the red tab after a shift', async () => {
      const before = await getAll({ tab: 'red' })
      expect(idsOf(before.items)).not.toContain(GRANT_IDS.boundaryRed)
      shiftMockClock(3 * MIN)
      const after = await getAll({ tab: 'red' })
      expect(idsOf(after.items)).toContain(GRANT_IDS.boundaryRed)
      expect(after.tabCounts.expired).toBe(before.tabCounts.expired + 1)
    })

    it('boundary seed about to expire moves to the expired tab after a shift', async () => {
      expect(idsOf((await getAll({ tab: 'expired' })).items)).not.toContain(
        GRANT_IDS.boundaryExpires
      )
      shiftMockClock(3 * MIN)
      expect(idsOf((await getAll({ tab: 'expired' })).items)).toContain(
        GRANT_IDS.boundaryExpires
      )
    })

    it('instants carry an explicit offset', async () => {
      const res = await getAll()
      expect(res.serverNow).toMatch(/[+-]\d\d:\d\d$/)
      for (const i of res.items) expect(i.createdAt).toMatch(/[+-]\d\d:\d\d$/)
    })
  })

  describe('getGrant', () => {
    const perms = async (id: string, admin: string | null) => {
      caller.set(admin)
      return (await detail(id)).permissions
    }
    const none = {
      canStart: false,
      canContinue: false,
      canTakeOver: false,
      canComplete: false
    }

    it('returns the detail with a nested restaurant, serverNow and times', async () => {
      const g: Grant = await detail(GRANT_IDS.inProgressA)
      expect(g.restaurant.nameEn).toBe('Falafel House')
      expect(g.restaurant.id).toBeTruthy()
      expect(g.number).toBeGreaterThan(1000)
      expect(g.startedAt).not.toBeNull()
      expect(g.completedAt).toBeNull()
      expect(Date.parse(g.expiresAt) - Date.parse(g.createdAt)).toBe(
        VALIDITY_MS
      )
      expect(g.serverNow).toBeTruthy()
      expect((await detail(GRANT_IDS.done)).completedAt).not.toBeNull()
      expect((await detail(GRANT_IDS.new2Hours)).startedAt).toBeNull()
    })

    it('permissions matrix per caller', async () => {
      // New, not expired
      for (const a of [MOCK_ADMIN_A, MOCK_ADMIN_B, MOCK_ADMIN_C]) {
        expect(await perms(GRANT_IDS.new2Hours, a.id)).toEqual({
          ...none,
          canStart: true
        })
      }
      // InProgress held by A
      expect(await perms(GRANT_IDS.inProgressA, MOCK_ADMIN_A.id)).toEqual({
        canStart: false,
        canContinue: true,
        canComplete: true,
        canTakeOver: false
      })
      for (const a of [MOCK_ADMIN_B, MOCK_ADMIN_C]) {
        expect(await perms(GRANT_IDS.inProgressA, a.id)).toEqual({
          ...none,
          canTakeOver: true
        })
      }
      // held by someone else: B holds, A may take over
      expect(await perms(GRANT_IDS.inProgressB, MOCK_ADMIN_A.id)).toEqual({
        ...none,
        canTakeOver: true
      })
      expect(await perms(GRANT_IDS.inProgressB, MOCK_ADMIN_B.id)).toEqual({
        canStart: false,
        canContinue: true,
        canComplete: true,
        canTakeOver: false
      })
    })

    it('all false for Done and Expired, for every caller', async () => {
      for (const a of [MOCK_ADMIN_A, MOCK_ADMIN_B, MOCK_ADMIN_C]) {
        expect(await perms(GRANT_IDS.done, a.id)).toEqual(none)
        expect(await perms(GRANT_IDS.expired, a.id)).toEqual(none)
      }
      expect((await detail(GRANT_IDS.expired)).status).toBe('Expired')
    })

    it('a grant that expires through the clock loses its permissions', async () => {
      expect(
        (await perms(GRANT_IDS.boundaryExpires, MOCK_ADMIN_A.id)).canStart
      ).toBe(true)
      shiftMockClock(3 * MIN)
      const g = await detail(GRANT_IDS.boundaryExpires)
      expect(g.status).toBe('Expired')
      expect(g.permissions).toEqual(none)
    })

    it('a caller with no identity can start a New grant but nothing else', async () => {
      expect(await perms(GRANT_IDS.new2Hours, null)).toEqual({
        ...none,
        canStart: true
      })
      expect(await perms(GRANT_IDS.inProgressA, null)).toEqual({
        ...none,
        canTakeOver: true
      })
    })

    it('Done is never urgent, even in the last 24 h of its validity', async () => {
      expect((await detail(GRANT_IDS.done)).isUrgent).toBe(false)
    })

    it('a lapsed-subscription restaurant request is a normal startable grant', async () => {
      const g = await detail(GRANT_IDS.lapsedSubscription)
      expect(g.restaurant.nameEn).toBe('Closed Cafe')
      expect(g.permissions.canStart).toBe(true)
    })

    it('unknown id gives 404 Grant.NotFound', async () => {
      const e = await errorOf(detail('00000000-0000-4000-8000-000000000000'))
      expect(e.status).toBe(404)
      expect(e.code).toBe('Grant.NotFound')
    })
  })

  describe('getChanges', () => {
    it('the done seed has more than 50 entries: Start, changes, Complete', async () => {
      const first = await changes(GRANT_IDS.done)
      expect(first.totalCount).toBe(DONE_SEED_CHANGE_COUNT + 2)
      expect(first.totalCount).toBeGreaterThan(CHANGES_PAGE_SIZE)
      expect(first.pageSize).toBe(50)
      expect(first.items).toHaveLength(50)
      expect(first.items[0].kind).toBe('Start')
      const second = await changes(GRANT_IDS.done, 2)
      expect(second.items).toHaveLength(first.totalCount - 50)
      expect(second.items.at(-1)!.kind).toBe('Complete')
    })

    it('is the flat wrapper with the grant id and number', async () => {
      const res = await changes(GRANT_IDS.done)
      expect(res.grantId).toBe(GRANT_IDS.done)
      expect(res.number).toBe((await detail(GRANT_IDS.done)).number)
      expect(res.pageNumber).toBe(1)
      expect(res.serverNow).toBeTruthy()
      expect(res).not.toHaveProperty('changes')
    })

    it('is ascending by at across pages', async () => {
      const a = await changes(GRANT_IDS.done, 1)
      const b = await changes(GRANT_IDS.done, 2)
      const ats = [...a.items, ...b.items].map((c) => Date.parse(c.at))
      expect(ats).toEqual([...ats].sort((x, y) => x - y))
    })

    it('entries carry kind, actor and at and no before/after values', async () => {
      const res = await changes(GRANT_IDS.done)
      for (const c of res.items) {
        expect(c.actor.id).toBeTruthy()
        expect(c.actor.name).toBeTruthy()
        expect(c.at).toBeTruthy()
        expect(Object.keys(c).sort()).toEqual(
          [
            'action',
            'actor',
            'area',
            'at',
            'id',
            'kind',
            'subArea',
            'takeOver',
            'targetNameAr',
            'targetNameEn'
          ].sort()
        )
        expect(JSON.stringify(c)).not.toMatch(/before|after|oldValue|newValue/i)
      }
      const change = res.items.find((c) => c.kind === 'Change')!
      expect(change.area).toBeTruthy()
      expect(change.takeOver).toBeNull()
      const start = res.items[0]
      expect(start.area).toBeNull()
      expect(start.action).toBeNull()
    })

    it('honours pageNumber and a smaller pageSize', async () => {
      const res = await changes(GRANT_IDS.done, 3, 20)
      expect(res.pageNumber).toBe(3)
      expect(res.pageSize).toBe(20)
      expect(res.items).toHaveLength(res.totalCount - 40)
    })

    it('a New grant has an empty list; an in-progress one has its Start', async () => {
      const empty = await changes(GRANT_IDS.new2Hours)
      expect(empty.items).toEqual([])
      expect(empty.totalCount).toBe(0)
      const prog = await changes(GRANT_IDS.inProgressB)
      expect(prog.items[0].kind).toBe('Start')
      expect(prog.items[0].actor.id).toBe(MOCK_ADMIN_B.id)
    })

    it('bad pageNumber or pageSize gives Paging.Invalid', async () => {
      const n = await errorOf(changes(GRANT_IDS.done, 0))
      expect(n.status).toBe(400)
      expect(n.code).toBe('SuperAdmin.Paging.Invalid')
      for (const size of [0, 51]) {
        const e = await errorOf(changes(GRANT_IDS.done, 1, size))
        expect(e.status).toBe(400)
        expect(e.code).toBe('SuperAdmin.Paging.Invalid')
      }
    })

    it('unknown id gives 404 Grant.NotFound', async () => {
      const e = await errorOf(changes('00000000-0000-4000-8000-000000000000'))
      expect(e.status).toBe(404)
      expect(e.code).toBe('Grant.NotFound')
    })
  })

  describe('failure flags', () => {
    const calls: [string, () => Promise<unknown>][] = [
      ['getNew', getNew],
      ['getAll', () => getAll()],
      ['getGrant', () => detail(GRANT_IDS.new2Hours)],
      ['getChanges', () => changes(GRANT_IDS.done)]
    ]

    it.each(calls)(
      'sa.mock.grantsFail makes %s fail with 500',
      async (_n, call) => {
        mockStore('grantsFail').set(true)
        const e = await errorOf(call())
        expect(e.status).toBe(500)
        expect(e.code).toBe('Server')
      }
    )

    it.each(calls)(
      'sa.mock.unauthenticated gives 401 on %s',
      async (_n, call) => {
        mockStore('unauthenticated').set(true)
        expect((await errorOf(call())).status).toBe(401)
      }
    )

    it.each(calls)('sa.mock.forbidden gives 403 on %s', async (_n, call) => {
      mockStore('forbidden').set(true)
      expect((await errorOf(call())).status).toBe(403)
    })

    it('the guard runs before parameter validation', async () => {
      mockStore('grantsFail').set(true)
      expect((await errorOf(getAll({ pageNumber: 0 }))).status).toBe(500)
    })

    it('editFail does not affect the grants reads', async () => {
      mockStore('editFail').set(true)
      await expect(getNew()).resolves.toBeDefined()
    })
  })
})

describe('GrantsMockService (actions)', () => {
  installMockStateReset()
  let svc: GrantsMockService
  const caller = signal<string | null>(MOCK_ADMIN_A.id)
  const router = { url: '/' }

  beforeEach(() => {
    caller.set(MOCK_ADMIN_A.id)
    router.url = '/'
    resetMockDevActions()
    TestBed.configureTestingModule({
      providers: [
        provideZeroLatencyMocks(),
        { provide: MockAdminService, useValue: { currentAdminId: caller } },
        { provide: AuthService, useValue: { userId: caller } },
        { provide: LanguageService, useValue: { lang: signal('en') } },
        { provide: Router, useValue: router }
      ]
    })
    svc = TestBed.inject(GrantsMockService)
  })

  afterEach(() => resetMockDevActions())

  const as = (admin: { id: string }) => caller.set(admin.id)
  const start = (id: string, v: number) => firstValueFrom(svc.start(id, v))
  const takeOver = (id: string, v: number, from: string) =>
    firstValueFrom(svc.takeOver(id, v, from))
  const complete = (id: string, v: number) =>
    firstValueFrom(svc.complete(id, v))
  const stored = (id: string) => loadGrants().find((g) => g.id === id)!
  const kinds = (id: string) => loadChanges(id).map((c) => c.kind)
  const inboxOf = (id: string): StoredNotification[] =>
    mockStore<StoredNotification[]>(`notifications.${id}`).get() ??
    seedInboxFor(id)
  const takenOverRows = (id: string) =>
    inboxOf(id).filter(
      (n) => n.categoryCode === NOTIFICATION_CATEGORY.supportRequestTakenOver
    ).length
  const deltas = (before: Map<string, number>) =>
    MOCK_ADMINS.map((a) => [a.id, takenOverRows(a.id) - before.get(a.id)!])
  const snapshot = () =>
    new Map(MOCK_ADMINS.map((a) => [a.id, takenOverRows(a.id)]))

  describe('start', () => {
    it('starts a New grant: InProgress, holder, version + 1, Start entry', async () => {
      const g = await start(GRANT_IDS.new2Hours, 1)
      expect(g.status).toBe('InProgress')
      expect(g.holder).toEqual({ id: MOCK_ADMIN_A.id, name: MOCK_ADMIN_A.name })
      expect(g.version).toBe(2)
      expect(g.startedAt).not.toBeNull()
      const entries = loadChanges(GRANT_IDS.new2Hours)
      expect(entries).toHaveLength(1)
      expect(entries[0].kind).toBe('Start')
      expect(entries[0].actor.id).toBe(MOCK_ADMIN_A.id)
    })

    it('Start race by version: one winner, the loser gets AlreadyStarted with the holder', async () => {
      const first = await start(GRANT_IDS.new2Hours, 1)
      as(MOCK_ADMIN_B)
      const e = await errorOf(start(GRANT_IDS.new2Hours, 1))
      expect(first.holder?.id).toBe(MOCK_ADMIN_A.id)
      expect(e.status).toBe(409)
      expect(e.code).toBe('Grant.AlreadyStarted')
      expect(e.holder).toEqual({
        id: MOCK_ADMIN_A.id,
        name: MOCK_ADMIN_A.name
      })
      expect(kinds(GRANT_IDS.new2Hours)).toEqual(['Start'])
    })

    it('a replay by the holder returns the detail and adds no entry', async () => {
      const first = await start(GRANT_IDS.new2Hours, 1)
      const again = await start(GRANT_IDS.new2Hours, 1)
      expect(again.version).toBe(first.version)
      expect(kinds(GRANT_IDS.new2Hours)).toEqual(['Start'])
    })

    it('A1: a Start by the current holder AFTER the grant expired is 409 Grant.Expired, not a 200 replay', async () => {
      // Unexpired: the holder's replay is a 200.
      await expect(start(GRANT_IDS.inProgressA, 2)).resolves.toBeDefined()
      shiftMockClock(stored(GRANT_IDS.inProgressA).expiresAtMs - mockNow() + 1)
      const e = await errorOf(start(GRANT_IDS.inProgressA, 2))
      expect(e.status).toBe(409)
      expect(e.code).toBe('Grant.Expired')
      // A non-holder is also Expired (expiry is checked before AlreadyStarted).
      as(MOCK_ADMIN_B)
      expect((await errorOf(start(GRANT_IDS.inProgressA, 2))).code).toBe(
        'Grant.Expired'
      )
    })

    it('Done is AlreadyDone, expired is Expired', async () => {
      expect((await errorOf(start(GRANT_IDS.done, 3))).code).toBe(
        'Grant.AlreadyDone'
      )
      expect((await errorOf(start(GRANT_IDS.expired, 2))).code).toBe(
        'Grant.Expired'
      )
    })

    it('a New grant with a different version is StaleVersion', async () => {
      const e = await errorOf(start(GRANT_IDS.new2Hours, 7))
      expect(e.status).toBe(409)
      expect(e.code).toBe('Grant.StaleVersion')
      expect(stored(GRANT_IDS.new2Hours).status).toBe('New')
    })

    it('forceStale gives StaleVersion only when the call would succeed', async () => {
      mockStore('forceStale').set(true)
      expect((await errorOf(start(GRANT_IDS.new2Hours, 1))).code).toBe(
        'Grant.StaleVersion'
      )
      expect((await errorOf(start(GRANT_IDS.done, 3))).code).toBe(
        'Grant.AlreadyDone'
      )
      expect((await errorOf(start(GRANT_IDS.expired, 2))).code).toBe(
        'Grant.Expired'
      )
      as(MOCK_ADMIN_B)
      expect((await errorOf(start(GRANT_IDS.inProgressA, 2))).code).toBe(
        'Grant.AlreadyStarted'
      )
      as(MOCK_ADMIN_A)
      await expect(start(GRANT_IDS.inProgressA, 2)).resolves.toBeDefined()
    })

    it('NotFound is 404 and grantsFail is 500', async () => {
      expect((await errorOf(start('nope', 1))).code).toBe('Grant.NotFound')
      mockStore('grantsFail').set(true)
      expect((await errorOf(start(GRANT_IDS.new2Hours, 1))).status).toBe(500)
    })
  })

  describe('takeOver', () => {
    it('stale holder: the first confirm is HolderChanged, the second succeeds', async () => {
      const first = await errorOf(
        takeOver(GRANT_IDS.inProgressB, 2, MOCK_ADMIN_B.id)
      )
      expect(first.status).toBe(409)
      expect(first.code).toBe('Grant.HolderChanged')
      expect(first.holder).toEqual({
        id: MOCK_ADMIN_B.id,
        name: MOCK_ADMIN_B.name
      })
      expect(stored(GRANT_IDS.inProgressB).version).toBe(2)

      const g = await takeOver(GRANT_IDS.inProgressB, 2, MOCK_ADMIN_B.id)
      expect(g.holder?.id).toBe(MOCK_ADMIN_A.id)
      expect(g.version).toBe(3)
      expect(g.status).toBe('InProgress')
    })

    it('an unexpected expectedHolderId is HolderChanged with the real holder', async () => {
      as(MOCK_ADMIN_B)
      const err = await errorOf(
        takeOver(GRANT_IDS.inProgressA, 2, MOCK_ADMIN_C.id)
      )
      expect(err.code).toBe('Grant.HolderChanged')
      expect(err.holder?.id).toBe(MOCK_ADMIN_A.id)
    })

    it('writes a TakeOver entry and does not extend validity', async () => {
      const before = stored(GRANT_IDS.inProgressA)
      as(MOCK_ADMIN_B)
      const g = await takeOver(GRANT_IDS.inProgressA, 2, MOCK_ADMIN_A.id)
      expect(stored(GRANT_IDS.inProgressA).expiresAtMs).toBe(before.expiresAtMs)
      expect(Date.parse(g.expiresAt)).toBe(before.expiresAtMs)
      expect(g.startedAt).not.toBeNull()
      const entry = loadChanges(GRANT_IDS.inProgressA).at(-1)!
      expect(entry.kind).toBe('TakeOver')
      expect(entry.takeOver).toEqual({
        fromId: MOCK_ADMIN_A.id,
        fromName: MOCK_ADMIN_A.name,
        toId: MOCK_ADMIN_B.id,
        toName: MOCK_ADMIN_B.name
      })
      const page = await firstValueFrom(svc.getChanges(GRANT_IDS.inProgressA))
      expect(page.number).toBe(before.number)
      expect(page.items.at(-1)?.takeOver?.toId).toBe(MOCK_ADMIN_B.id)
      expect(page.items.at(-1)?.at).toBeTruthy()
    })

    it('notifies the PREVIOUS holder only (assert on every admin inbox)', async () => {
      const before = snapshot()
      as(MOCK_ADMIN_B)
      await takeOver(GRANT_IDS.inProgressA, 2, MOCK_ADMIN_A.id)
      expect(deltas(before)).toEqual(
        MOCK_ADMINS.map((a) => [a.id, a.id === MOCK_ADMIN_A.id ? 1 : 0])
      )
      const row = inboxOf(MOCK_ADMIN_A.id).at(-1)!
      expect(row.categoryCode).toBe(
        NOTIFICATION_CATEGORY.supportRequestTakenOver
      )
      expect(row.actionLink).toContain(GRANT_IDS.inProgressA)
    })

    it('pings the realtime source', async () => {
      const pings = jest.fn()
      TestBed.inject(NotificationsMockRealtime).ping$.subscribe(pings)
      as(MOCK_ADMIN_B)
      await takeOver(GRANT_IDS.inProgressA, 2, MOCK_ADMIN_A.id)
      expect(pings).toHaveBeenCalledTimes(1)
    })

    it('AlreadyHolder, NotInProgress, Expired', async () => {
      expect(
        (await errorOf(takeOver(GRANT_IDS.inProgressA, 2, MOCK_ADMIN_A.id)))
          .code
      ).toBe('Grant.AlreadyHolder')
      expect(
        (await errorOf(takeOver(GRANT_IDS.new2Hours, 1, MOCK_ADMIN_B.id))).code
      ).toBe('Grant.NotInProgress')
      expect(
        (await errorOf(takeOver(GRANT_IDS.done, 3, MOCK_ADMIN_A.id))).code
      ).toBe('Grant.NotInProgress')
      as(MOCK_ADMIN_B)
      expect(
        (await errorOf(takeOver(GRANT_IDS.expired, 2, MOCK_ADMIN_A.id))).code
      ).toBe('Grant.Expired')
    })

    it('a wrong version is StaleVersion; forceStale only after specific checks', async () => {
      as(MOCK_ADMIN_B)
      expect(
        (await errorOf(takeOver(GRANT_IDS.inProgressA, 9, MOCK_ADMIN_A.id)))
          .code
      ).toBe('Grant.StaleVersion')
      mockStore('forceStale').set(true)
      expect(
        (await errorOf(takeOver(GRANT_IDS.inProgressA, 2, MOCK_ADMIN_A.id)))
          .code
      ).toBe('Grant.StaleVersion')
      expect(
        (await errorOf(takeOver(GRANT_IDS.new2Hours, 1, MOCK_ADMIN_A.id))).code
      ).toBe('Grant.NotInProgress')
      as(MOCK_ADMIN_A)
      expect(
        (await errorOf(takeOver(GRANT_IDS.inProgressA, 2, MOCK_ADMIN_A.id)))
          .code
      ).toBe('Grant.AlreadyHolder')
    })
  })

  describe('complete', () => {
    it('the holder closes the grant: Done, Complete entry, permissions all false', async () => {
      const g = await complete(GRANT_IDS.inProgressA, 2)
      expect(g.status).toBe('Done')
      expect(g.completedAt).not.toBeNull()
      expect(g.holder?.id).toBe(MOCK_ADMIN_A.id)
      expect(g.version).toBe(3)
      expect(g.permissions).toEqual({
        canStart: false,
        canContinue: false,
        canTakeOver: false,
        canComplete: false
      })
      expect(kinds(GRANT_IDS.inProgressA).at(-1)).toBe('Complete')
    })

    it('a replay by the holder returns Done with no new entry', async () => {
      await complete(GRANT_IDS.inProgressA, 2)
      const count = loadChanges(GRANT_IDS.inProgressA).length
      const again = await complete(GRANT_IDS.inProgressA, 2)
      expect(again.status).toBe('Done')
      expect(loadChanges(GRANT_IDS.inProgressA)).toHaveLength(count)
    })

    it('a non-holder gets 403 NotHolder with a Result body and value.holder', async () => {
      as(MOCK_ADMIN_B)
      const e = await errorOf(complete(GRANT_IDS.inProgressA, 2))
      expect(e.status).toBe(403)
      expect(e.code).toBe('Grant.NotHolder')
      expect(e.holder).toEqual({
        id: MOCK_ADMIN_A.id,
        name: MOCK_ADMIN_A.name
      })
      const done = await errorOf(complete(GRANT_IDS.done, 3))
      expect(done.status).toBe(403)
      expect(done.code).toBe('Grant.NotHolder')
      expect(stored(GRANT_IDS.inProgressA).status).toBe('InProgress')
    })

    it('New is NotInProgress, expired is Expired, wrong version is StaleVersion', async () => {
      expect((await errorOf(complete(GRANT_IDS.new2Hours, 1))).code).toBe(
        'Grant.NotInProgress'
      )
      expect((await errorOf(complete(GRANT_IDS.expired, 2))).code).toBe(
        'Grant.Expired'
      )
      expect((await errorOf(complete(GRANT_IDS.inProgressA, 9))).code).toBe(
        'Grant.StaleVersion'
      )
    })

    it('expiry mid-edit: passing the expiry makes Complete fail with Expired', async () => {
      stored(GRANT_IDS.inProgressA) // seed before the clock moves
      shiftMockClock(10 * DAY)
      expect((await errorOf(complete(GRANT_IDS.inProgressA, 2))).code).toBe(
        'Grant.Expired'
      )
    })

    it('forceStale applies only when the call would succeed', async () => {
      mockStore('forceStale').set(true)
      expect((await errorOf(complete(GRANT_IDS.inProgressA, 2))).code).toBe(
        'Grant.StaleVersion'
      )
      as(MOCK_ADMIN_B)
      expect((await errorOf(complete(GRANT_IDS.inProgressA, 2))).code).toBe(
        'Grant.NotHolder'
      )
    })

    it('Done leaves the restaurant other open grants untouched', async () => {
      const restaurantId = stored(GRANT_IDS.inProgressA).restaurantId
      const before = loadGrants().filter(
        (g) => g.restaurantId === restaurantId && g.id !== GRANT_IDS.inProgressA
      )
      await complete(GRANT_IDS.inProgressA, 2)
      const after = loadGrants().filter(
        (g) => g.restaurantId === restaurantId && g.id !== GRANT_IDS.inProgressA
      )
      expect(after).toEqual(before)
    })
  })

  describe('Simulate takeover by another admin (FE-T324)', () => {
    const action = () =>
      mockDevActions().find((a) => a.id === SIMULATE_TAKEOVER_ACTION_ID)!

    it('is disabled with no in-progress grant held and enabled once held', async () => {
      as(MOCK_ADMIN_C)
      expect(action().enabled()).toBe(false)
      as(MOCK_ADMIN_A)
      expect(action().enabled()).toBe(true)
      await complete(GRANT_IDS.inProgressA, 2)
      expect(action().enabled()).toBe(false)
      await start(GRANT_IDS.new2Hours, 1)
      expect(action().enabled()).toBe(true)
    })

    it('makes C the holder, bumps the version, appends the entry, notifies only A, and A then gets NotHolder', async () => {
      await start(GRANT_IDS.new2Hours, 1)
      const before = snapshot()
      await action().run()

      const g = stored(GRANT_IDS.new2Hours)
      expect(g.holder?.id).toBe(MOCK_ADMIN_C.id)
      expect(g.version).toBe(3)
      const entry = loadChanges(GRANT_IDS.new2Hours).at(-1)!
      expect(entry.kind).toBe('TakeOver')
      expect(entry.takeOver).toEqual({
        fromId: MOCK_ADMIN_A.id,
        fromName: MOCK_ADMIN_A.name,
        toId: MOCK_ADMIN_C.id,
        toName: MOCK_ADMIN_C.name
      })
      expect(deltas(before)).toEqual(
        MOCK_ADMINS.map((a) => [a.id, a.id === MOCK_ADMIN_A.id ? 1 : 0])
      )
      const e = await errorOf(complete(GRANT_IDS.new2Hours, 3))
      expect(e.status).toBe(403)
      expect(e.code).toBe('Grant.NotHolder')
      expect(e.holder?.id).toBe(MOCK_ADMIN_C.id)
    })

    it('makes mock admin A the holder when the signed-in admin is C', async () => {
      as(MOCK_ADMIN_C)
      await start(GRANT_IDS.new2Hours, 1)
      await action().run()
      expect(stored(GRANT_IDS.new2Hours).holder?.id).toBe(MOCK_ADMIN_A.id)
    })

    it('prefers the grant open in the route', async () => {
      await start(GRANT_IDS.new2Hours, 1)
      router.url = `/support-requests/${GRANT_IDS.inProgressA}`
      await action().run()
      expect(stored(GRANT_IDS.inProgressA).holder?.id).toBe(MOCK_ADMIN_C.id)
      expect(stored(GRANT_IDS.new2Hours).holder?.id).toBe(MOCK_ADMIN_A.id)
    })
  })
})
