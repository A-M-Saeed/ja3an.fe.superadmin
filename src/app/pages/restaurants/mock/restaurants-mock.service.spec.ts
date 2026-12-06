import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { mockToday } from '@core/mocks/mock-range'
import { mockStore } from '@core/mocks/mock-store'
import { getRestaurantDetailsSeed } from '@core/mocks/seed/restaurant-details-seed'
import {
  BIG_FINANCIALS_RESTAURANT,
  BIG_FINANCIALS_SHIFT_COUNT
} from '@core/mocks/seed/restaurant-financials-seed'
import {
  EMPTY_KITCHEN_NAME,
  FAILING_GRILL_NAME,
  RESTAURANTS_SEED,
  SeedRestaurant
} from '@core/mocks/seed/restaurants-seed'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
import { installMockStateReset } from '@core/mocks/testing/reset-mock-state'
import { normalizeArabic } from '@core/restaurant-options/arabic-normalize'
import { addDays, cairoDateOf } from '@core/time/cairo-time'
import { WORK_DAY_CODES } from '../restaurant-details.types'
import { RestaurantListItem, RestaurantsQuery } from '../restaurants-api.types'
import {
  FINANCIALS_CAP,
  MAX_Q_LENGTH,
  RestaurantsMockService
} from './restaurants-mock.service'

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000'

const errorOf = async (p: Promise<unknown>): Promise<ApiError> => {
  try {
    await p
  } catch (e) {
    return e as ApiError
  }
  throw new Error('expected a failure')
}

const byName = (name: string): SeedRestaurant => {
  const r = RESTAURANTS_SEED.find((x) => x.nameEn === name)
  if (!r) throw new Error(`no seed restaurant ${name}`)
  return r
}

const FORBIDDEN_KEY =
  /password|secret|credential|kyc|token|hash|^ip$|ipaddress|^mac$|macaddress|networkinfo|^script|scriptcontent|payload|^pin$|pincode|national_?id|mobile|customer|gallery|planlimit|dinein|accepting|scheduledorders|whatsapp|website/i
const ALLOWED_PHONE_KEYS = new Set([
  'phoneNumber',
  'alternativePhoneNumber',
  'callCenterNumber'
])

/** Every key (at any depth) that must never appear in the details DTO. */
function forbiddenKeys(value: unknown, path = '$'): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((v, i) => forbiddenKeys(v, `${path}[${i}]`))
  }
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => {
      const here = `${path}.${k}`
      const bad =
        FORBIDDEN_KEY.test(k) ||
        (/phone/i.test(k) && !ALLOWED_PHONE_KEYS.has(k))
      return [...(bad ? [here] : []), ...forbiddenKeys(v, here)]
    })
  }
  return []
}

describe('RestaurantsMockService', () => {
  installMockStateReset()
  let svc: RestaurantsMockService
  let today: string

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZeroLatencyMocks()] })
    svc = TestBed.inject(RestaurantsMockService)
    today = mockToday()
  })

  const list = (over: Partial<RestaurantsQuery> = {}) =>
    firstValueFrom(svc.getList({ pageNumber: 1, pageSize: 50, ...over }))
  const all = async (over: Partial<RestaurantsQuery> = {}) => {
    const rows: RestaurantListItem[] = []
    for (let n = 1; ; n++) {
      const page = await list({ ...over, pageNumber: n, pageSize: 10 })
      rows.push(...page.items)
      if (rows.length >= page.totalCount || page.items.length === 0) return rows
    }
  }
  const details = (id: string) => firstValueFrom(svc.getDetails(id))
  const financials = (id: string, from: string, to: string) =>
    firstValueFrom(svc.getFinancials(id, from, to))
  const range = (days: number): [string, string] => [
    addDays(today, -(days - 1)),
    today
  ]

  describe('getList', () => {
    it('pages on the server with the notifications shape', async () => {
      const page = await list({ pageNumber: 2, pageSize: 10 })
      expect(page.pageNumber).toBe(2)
      expect(page.pageSize).toBe(10)
      expect(page.totalCount).toBe(RESTAURANTS_SEED.length)
      expect(page.items).toHaveLength(
        Math.min(10, RESTAURANTS_SEED.length - 10)
      )
      const beyond = await list({ pageNumber: 99, pageSize: 10 })
      expect(beyond.items).toEqual([])
      expect(beyond.totalCount).toBe(RESTAURANTS_SEED.length)
    })

    it('walks every restaurant exactly once across pages', async () => {
      const ids = (await all()).map((r) => r.id)
      expect(new Set(ids).size).toBe(RESTAURANTS_SEED.length)
      expect(ids).toHaveLength(RESTAURANTS_SEED.length)
    })

    it('rejects a pageSize outside 1..50 or not an integer with Paging.Invalid (no clamp)', async () => {
      for (const pageSize of [0, 51, 100, 2.5]) {
        const e = await errorOf(list({ pageSize }))
        expect(e.code).toBe('SuperAdmin.Paging.Invalid')
        expect(e.status).toBe(400)
      }
      expect((await list({ pageSize: 50 })).pageSize).toBe(50)
      expect((await list({ pageSize: 1 })).items).toHaveLength(1)
    })

    it('runs the failure guard before any validation', async () => {
      mockStore<boolean>('dashboardFail').set(true)
      const e = await errorOf(list({ pageNumber: 0 }))
      expect(e.status).toBe(500)
    })

    it('rejects pageNumber below 1 with Paging.Invalid', async () => {
      const e = await errorOf(list({ pageNumber: 0 }))
      expect(e.code).toBe('SuperAdmin.Paging.Invalid')
      expect(e.status).toBe(400)
    })

    it('searches names with Arabic normalisation, case-insensitively', async () => {
      const en = await list({ q: 'AL SHAM' })
      expect(en.items.map((r) => r.nameEn)).toContain('Al Sham Restaurant')
      const ar = await list({ q: 'مطعم الشام' })
      expect(ar.items.map((r) => r.nameEn)).toContain('Al Sham Restaurant')
      // Alef with hamza folds to a plain alef.
      const folded = await list({ q: 'مخبز الايمان' })
      expect(folded.items.map((r) => r.nameAr)).toContain('مخبز الإيمان')
    })

    it('trims q and treats whitespace-only as no filter', async () => {
      const total = (await list()).totalCount
      expect((await list({ q: '   ' })).totalCount).toBe(total)
      const trimmed = await list({ q: '  Al Sham  ' })
      expect(trimmed.totalCount).toBe((await list({ q: 'Al Sham' })).totalCount)
      expect(trimmed.totalCount).toBeGreaterThan(0)
    })

    it('rejects a q longer than 100 characters, accepts exactly 100', async () => {
      const e = await errorOf(list({ q: 'a'.repeat(MAX_Q_LENGTH + 1) }))
      expect(e.status).toBe(400)
      expect(e.code).toBe('SuperAdmin.Validation.Failed')
      await expect(list({ q: 'a'.repeat(MAX_Q_LENGTH) })).resolves.toBeDefined()
    })

    describe('sort (PROPOSED)', () => {
      it('sorts by branchCount both ways with name then id as tie-break', async () => {
        const asc = await all({ sortBy: 'branchCount', sortDir: 'asc' })
        const desc = await all({ sortBy: 'branchCount', sortDir: 'desc' })
        const counts = asc.map((r) => r.branchCount)
        expect(counts).toEqual([...counts].sort((a, b) => a - b))
        expect(desc.map((r) => r.branchCount)).toEqual(
          [...counts].sort((a, b) => b - a)
        )
        expect(new Set(asc.map((r) => r.id))).toEqual(
          new Set(desc.map((r) => r.id))
        )
      })

      it('sorts by isActive: inactive first ascending, active first descending', async () => {
        const asc = await all({ sortBy: 'isActive', sortDir: 'asc' })
        const desc = await all({ sortBy: 'isActive', sortDir: 'desc' })
        expect(asc[0].isActive).toBe(false)
        expect(desc[0].isActive).toBe(true)
      })

      it('sorts by name descending', async () => {
        const asc = await all({ sortBy: 'name', sortDir: 'asc' })
        const desc = await all({ sortBy: 'name', sortDir: 'desc' })
        expect(desc.map((r) => r.id)).toEqual(asc.map((r) => r.id).reverse())
      })

      it('rejects a column that is not sortable (plan, isPaid) with code sortBy', async () => {
        const e = await errorOf(
          list({ sortBy: 'plan' as unknown as 'name', sortDir: 'asc' })
        )
        expect(e.status).toBe(400)
        expect(e.code).toBe('sortBy')
        expect(e.validationErrors.map((f) => f.code)).toEqual(['sortBy'])
      })

      it('rejects a bad direction with code sortDir', async () => {
        const e = await errorOf(
          list({ sortBy: 'name', sortDir: 'up' as unknown as 'asc' })
        )
        expect(e.status).toBe(400)
        expect(e.code).toBe('sortDir')
      })

      it('the default order is the normalised name (nameEn, else nameAr) then id ascending', async () => {
        const rows = await all()
        const key = (r: RestaurantListItem): string =>
          normalizeArabic(r.nameEn ?? r.nameAr ?? '')
        for (let i = 1; i < rows.length; i++) {
          const a = rows[i - 1]
          const b = rows[i]
          expect(key(a) <= key(b)).toBe(true)
          if (key(a) === key(b)) expect(a.id < b.id).toBe(true)
        }
      })
    })

    it('shows the plan product name and paid state; no subscription is free with null names', async () => {
      const items = await all()
      const sham = items.find((r) => r.nameEn === 'Al Sham Restaurant')
      expect(sham?.isPaid).toBe(true)
      expect(sham?.planNameEn).toBeTruthy()
      expect(sham?.planNameAr).toBeTruthy()
      const none = items.filter((r) => !r.planNameEn && !r.planNameAr)
      expect(none.length).toBeGreaterThan(0)
      for (const r of none) expect(r.isPaid).toBe(false)
      for (const r of items) {
        if (r.isPaid) expect(r.planNameEn).toBeTruthy()
      }
    })

    it('agrees with the details seed (branch count, plan, active)', async () => {
      const items = await all()
      for (const item of items) {
        const d = getRestaurantDetailsSeed(item.id)
        expect(item.branchCount).toBe(d?.branches.length)
        expect(item.isActive).toBe(d?.isActive)
        expect(item.planNameEn ?? null).toBe(
          d?.currentPlan?.productNameEn ?? null
        )
        expect(item.isPaid).toBe(d?.currentPlan?.isPaid ?? false)
      }
      const empty = items.find((r) => r.nameEn === EMPTY_KITCHEN_NAME)
      expect(empty?.branchCount).toBe(0)
    })

    it('includes inactive restaurants', async () => {
      expect((await all()).some((r) => !r.isActive)).toBe(true)
    })

    it('fails with 500 when the dashboard failure flag is on', async () => {
      mockStore<boolean>('dashboardFail').set(true)
      const e = await errorOf(list())
      expect(e.status).toBe(500)
    })
  })

  describe('getDetails', () => {
    it('answers 404 Restaurant.NotFound for an unknown id', async () => {
      const e = await errorOf(details(UNKNOWN_ID))
      expect(e.status).toBe(404)
      expect(e.code).toBe('Restaurant.NotFound')
    })

    it('carries the six sections', async () => {
      const r = byName('Al Sham Restaurant')
      const d = await details(r.id)
      expect(d.id).toBe(r.id)
      expect(d.basics.nameEn).toBe('Al Sham Restaurant')
      expect(d.settings.currency).toBe('EGP')
      expect(d.branches.length).toBe(r.branches.length)
      expect(d.menuCounts.items).toBeGreaterThanOrEqual(0)
      expect(Array.isArray(d.devices)).toBe(true)
      expect(d.currentPlan).toBeDefined()
    })

    it('never carries a forbidden field at any depth (every restaurant)', async () => {
      for (const r of RESTAURANTS_SEED) {
        if (r.reserved === 'failing') continue
        expect(forbiddenKeys(await details(r.id))).toEqual([])
      }
    })

    it('the forbidden walk really flags what it should', () => {
      expect(
        forbiddenKeys({
          a: { deviceToken: 'x', phone: 'y', phoneNumber: 'ok' },
          b: [{ networkInfo: {}, national_id: 1, ipAddress: 'z' }]
        })
      ).toEqual([
        '$.a.deviceToken',
        '$.a.phone',
        '$.b[0].networkInfo',
        '$.b[0].national_id',
        '$.b[0].ipAddress'
      ])
    })

    it('has no gallery, plan-limit, dine-in or accepting-orders flag', async () => {
      const d = await details(byName('Al Sham Restaurant').id)
      const text = JSON.stringify(d).toLowerCase()
      for (const word of [
        'gallery',
        'planlimit',
        'dinein',
        'acceptingorders',
        'scheduledorders'
      ]) {
        expect(text).not.toContain(word)
      }
    })

    it('every branch has 7 work-schedule rows SAT..FRI with string day codes', async () => {
      for (const r of RESTAURANTS_SEED) {
        if (r.reserved === 'failing') continue
        for (const b of (await details(r.id)).branches) {
          expect(b.workSchedule.map((w) => w.day)).toEqual([...WORK_DAY_CODES])
          for (const w of b.workSchedule) {
            expect(typeof w.day).toBe('string')
            expect(Object.keys(w).sort()).toEqual(
              ['day', 'from', 'is24Hours', 'to'].sort()
            )
          }
        }
      }
    })

    it('"Old KDS" is inactive, has deactivatedAt and no token field', async () => {
      const d = await details(byName('Al Sham Restaurant').id)
      const kds = d.devices.find((x) => x.name === 'Old KDS')
      expect(kds).toBeDefined()
      expect(kds?.isActive).toBe(false)
      expect(kds?.deactivatedAt).toBeTruthy()
      expect(Object.keys(kds ?? {}).some((k) => /token/i.test(k))).toBe(false)
    })

    it('seeds the nullable names: a branch without place names, a nameless device and zone, a plan without product names', async () => {
      const sham = await details(byName('Al Sham Restaurant').id)
      const noPlace = sham.branches.find((b) => b.cityName === null)
      expect(noPlace).toBeDefined()
      expect(noPlace?.cityNameAr).toBeNull()
      expect(noPlace?.governerateName).toBeNull()
      expect(noPlace?.governerateNameAr).toBeNull()
      expect(noPlace?.countryName).toBeNull()
      expect(noPlace?.countryNameAr).toBeNull()
      expect(sham.devices.some((x) => x.name === null)).toBe(true)
      expect(
        sham.branches.some((b) => b.deliveryZones.some((z) => z.name === null))
      ).toBe(true)
      const lapsed = await details(byName('Closed Cafe').id)
      expect(lapsed.currentPlan?.productNameAr).toBeNull()
      expect(lapsed.currentPlan?.productNameEn).toBeNull()
    })

    it('hands out fresh copies (mutating one does not leak)', async () => {
      const id = byName('Al Sham Restaurant').id
      const a = await details(id)
      a.basics.nameEn = 'changed'
      a.branches.length = 0
      const b = await details(id)
      expect(b.basics.nameEn).toBe('Al Sham Restaurant')
      expect(b.branches.length).toBeGreaterThan(0)
    })

    it('"Empty Kitchen" has no branches and no devices', async () => {
      const d = await details(byName(EMPTY_KITCHEN_NAME).id)
      expect(d.branches).toEqual([])
      expect(d.devices).toEqual([])
    })

    it('"Failing Grill" fails the whole call with 500', async () => {
      const e = await errorOf(details(byName(FAILING_GRILL_NAME).id))
      expect(e.status).toBe(500)
    })

    it('fails with 500 when the dashboard failure flag is on', async () => {
      mockStore<boolean>('dashboardFail').set(true)
      const e = await errorOf(details(byName('Al Sham Restaurant').id))
      expect(e.status).toBe(500)
    })
  })

  describe('getFinancials', () => {
    it('answers 404 Restaurant.NotFound for an unknown id', async () => {
      const [from, to] = range(30)
      const e = await errorOf(financials(UNKNOWN_ID, from, to))
      expect(e.status).toBe(404)
      expect(e.code).toBe('Restaurant.NotFound')
    })

    it('validates the range like the other dashboards', async () => {
      const id = byName('Al Sham Restaurant').id
      const codeOf = async (from: string, to: string) =>
        (await errorOf(financials(id, from, to))).code
      expect(await codeOf('2026-13-01', today)).toBe('SuperAdmin.Range.Invalid')
      expect(await codeOf(today, addDays(today, -1))).toBe(
        'SuperAdmin.Range.Invalid'
      )
      expect(await codeOf(today, addDays(today, 1))).toBe(
        'SuperAdmin.Range.FutureDate'
      )
      expect(await codeOf(addDays(today, -400), today)).toBe(
        'SuperAdmin.Range.TooLong'
      )
    })

    it('keeps shifts and expenses inside the period by the Cairo date of openedAt', async () => {
      const id = byName('Al Sham Restaurant').id
      const [from, to] = range(14)
      const f = await financials(id, from, to)
      expect(f.from).toBe(from)
      expect(f.to).toBe(to)
      expect(f.currency).toBe('EGP')
      expect(f.shifts.length).toBeGreaterThan(0)
      for (const s of f.shifts) {
        const day = cairoDateOf(s.openedAt)
        expect(day >= from && day <= to).toBe(true)
      }
      for (const e of f.expenses) {
        expect(e.date >= from && e.date <= to).toBe(true)
      }
      const opened = f.shifts.map((s) => s.openedAt)
      expect([...opened].sort().reverse()).toEqual(opened)
      expect(f.isTruncated).toBe(false)
      expect(f.totals.shiftCount).toBe(f.shifts.length)
      expect(f.totals.totalSales).toBeCloseTo(
        f.shifts.reduce((n, s) => n + s.cashSales + s.nonCashSales, 0),
        2
      )
      expect(f.totals.expensesTotal).toBeCloseTo(
        f.expenses.reduce((n, e) => n + e.amount, 0),
        2
      )
      // A narrower period yields a subset.
      const one = await financials(id, today, today)
      expect(one.shifts.length).toBeLessThan(f.shifts.length)
      for (const s of one.shifts) expect(cairoDateOf(s.openedAt)).toBe(today)
    })

    it('an Open shift has null closedAt, closingCash, expectedCash and difference', async () => {
      const id = byName('Al Sham Restaurant').id
      const f = await financials(id, ...range(45))
      const open = f.shifts.filter((s) => s.status === 'Open')
      expect(open.length).toBeGreaterThan(0)
      for (const s of open) {
        expect(s.closedAt).toBeNull()
        expect(s.closingCash).toBeNull()
        expect(s.expectedCash).toBeNull()
        expect(s.difference).toBeNull()
      }
      for (const s of f.shifts) {
        expect(Object.keys(s).some((k) => /closedBy|closer/i.test(k))).toBe(
          false
        )
      }
    })

    it('is truncated at the cap with totals over the whole range (90 days)', async () => {
      const id = byName(BIG_FINANCIALS_RESTAURANT).id
      const f = await financials(id, ...range(90))
      expect(f.isTruncated).toBe(true)
      expect(f.shifts).toHaveLength(FINANCIALS_CAP)
      expect(f.totals.shiftCount).toBe(BIG_FINANCIALS_SHIFT_COUNT)
      const listed = f.shifts.reduce(
        (n, s) => n + s.cashSales + s.nonCashSales,
        0
      )
      expect(f.totals.totalSales).toBeGreaterThan(listed)
      // The cut keeps the newest rows.
      const opened = f.shifts.map((s) => s.openedAt)
      expect([...opened].sort().reverse()).toEqual(opened)
    })

    it('is not truncated for the default 30 days', async () => {
      const id = byName(BIG_FINANCIALS_RESTAURANT).id
      const f = await financials(id, ...range(30))
      expect(f.isTruncated).toBe(false)
      expect(f.shifts.length).toBe(f.totals.shiftCount)
      expect(f.shifts.length).toBeLessThan(FINANCIALS_CAP)
      expect(f.shifts.length).toBeGreaterThan(0)
    })

    it('"Empty Kitchen" returns empty arrays and zero totals', async () => {
      const f = await financials(byName(EMPTY_KITCHEN_NAME).id, ...range(30))
      expect(f.shifts).toEqual([])
      expect(f.expenses).toEqual([])
      expect(f.totals).toEqual({
        shiftCount: 0,
        totalSales: 0,
        expensesTotal: 0
      })
      expect(f.isTruncated).toBe(false)
    })

    it('"Failing Grill" fails financials with 500', async () => {
      const e = await errorOf(
        financials(byName(FAILING_GRILL_NAME).id, ...range(30))
      )
      expect(e.status).toBe(500)
    })

    it('Failing Grill fails details and financials independently', async () => {
      const id = byName(FAILING_GRILL_NAME).id
      const [d, f] = await Promise.allSettled([
        details(id),
        financials(id, ...range(30))
      ])
      expect(d.status).toBe('rejected')
      expect(f.status).toBe('rejected')
      // Another restaurant is unaffected by either call.
      const other = byName('Al Sham Restaurant').id
      await expect(details(other)).resolves.toBeDefined()
      await expect(financials(other, ...range(30))).resolves.toBeDefined()
    })
  })
})
