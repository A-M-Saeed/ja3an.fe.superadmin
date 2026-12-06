import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { mockStore } from '@core/mocks/mock-store'
import {
  NO_CURRENCY_NAME,
  RESTAURANTS_SEED
} from '@core/mocks/seed/restaurants-seed'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
import { installMockStateReset } from '@core/mocks/testing/reset-mock-state'
import { RestaurantOptionsMockService } from './restaurant-options-mock.service'

const GUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('RestaurantOptionsMockService', () => {
  installMockStateReset()
  let svc: RestaurantOptionsMockService

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZeroLatencyMocks()] })
    svc = TestBed.inject(RestaurantOptionsMockService)
  })

  it('returns every seed restaurant, active and inactive', async () => {
    const list = await firstValueFrom(svc.getOptions())
    expect(list).toHaveLength(RESTAURANTS_SEED.length)
    expect(list).toHaveLength(40)
    expect(list.some((o) => !o.isActive)).toBe(true)
    expect(list.every((o) => GUID.test(o.id))).toBe(true)
    expect(new Set(list.map((o) => o.id)).size).toBe(40)
  })

  it('has restaurants in EGP, USD and SAR with the specified USD pair', async () => {
    const list = await firstValueFrom(svc.getOptions())
    const names = (c: string): string[] =>
      list.filter((o) => o.currency === c).map((o) => o.nameEn as string)
    expect(names('USD').sort()).toEqual(['Dollar Diner', 'Liberty Burgers'])
    expect(names('SAR').length).toBeGreaterThanOrEqual(2)
    expect(names('SAR')).toEqual(
      expect.arrayContaining(['Riyadh Grill', 'Desert Rose'])
    )
    expect(names('EGP').length).toBeGreaterThan(20)
    expect(list.some((o) => o.nameAr == null)).toBe(true)
    expect(list.some((o) => o.nameEn == null)).toBe(true)
  })

  it('a restaurant without a Currency setting has a null currency (no default)', async () => {
    const noCurrency = RESTAURANTS_SEED.filter((r) => r.currency === undefined)
    expect(noCurrency.map((r) => r.nameEn)).toEqual([NO_CURRENCY_NAME])
    const list = await firstValueFrom(svc.getOptions())
    expect(list.find((o) => o.id === noCurrency[0].id)?.currency).toBeNull()
    expect(list.filter((o) => o.currency === null)).toHaveLength(1)
    expect(
      list.filter((o) => o.currency === 'EGP').map((o) => o.nameEn)
    ).not.toContain(NO_CURRENCY_NAME)
  })

  it('is ordered by name then id and carries the branch count', async () => {
    const list = await firstValueFrom(svc.getOptions())
    const keys = list.map((o) => (o.nameEn || o.nameAr || '').toLowerCase())
    expect(keys).toEqual([...keys].sort())
    const sham = list.find((o) => o.nameEn === 'Al Sham Restaurant')
    expect(sham?.branchCount).toBe(3)
  })

  it('returns the cached list again while the ETag matches', async () => {
    const first = await firstValueFrom(svc.getOptions())
    const second = await firstValueFrom(svc.getOptions())
    expect(second).toBe(first)
  })

  it('lists the branches of a restaurant and none for one without', async () => {
    const list = await firstValueFrom(svc.getOptions())
    const withBranches = list.find((o) => o.branchCount > 0)!
    const without = list.find((o) => o.branchCount === 0)!
    const branches = await firstValueFrom(svc.getBranches(withBranches.id))
    expect(branches).toHaveLength(withBranches.branchCount)
    expect(Object.keys(branches[0]).sort()).toEqual(['id', 'nameAr', 'nameEn'])
    expect(await firstValueFrom(svc.getBranches(without.id))).toEqual([])
  })

  it('rejects an unknown restaurant with 404 Restaurant.NotFound', async () => {
    const err = await firstValueFrom(
      svc.getBranches('00000000-0000-4000-8000-000000000000')
    ).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect((err as ApiError).status).toBe(404)
    expect((err as ApiError).code).toBe('Restaurant.NotFound')
  })

  it('fails Failing Grill branches with 500', async () => {
    const id = RESTAURANTS_SEED.find((r) => r.nameEn === 'Failing Grill')!.id
    const err = await firstValueFrom(svc.getBranches(id)).catch(
      (e: unknown) => e
    )
    expect((err as ApiError).status).toBe(500)
  })

  it('honours sa.mock.dashboardFail on both calls', async () => {
    mockStore<boolean>('dashboardFail').set(true)
    const a = await firstValueFrom(svc.getOptions()).catch((e: unknown) => e)
    expect((a as ApiError).status).toBe(500)
    const b = await firstValueFrom(
      svc.getBranches(RESTAURANTS_SEED[0].id)
    ).catch((e: unknown) => e)
    expect((b as ApiError).status).toBe(500)
  })
})
