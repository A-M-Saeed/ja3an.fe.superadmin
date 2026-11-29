import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { mockStore } from '@core/mocks/mock-store'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
import { installMockStateReset } from '@core/mocks/testing/reset-mock-state'
import { LookupsMockService } from './lookups-mock.service'

describe('LookupsMockService', () => {
  installMockStateReset()
  let svc: LookupsMockService

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZeroLatencyMocks()] })
    svc = TestBed.inject(LookupsMockService)
  })

  it('returns 21 cuisines, 4 price ranges and 4 business types', async () => {
    const l = await firstValueFrom(svc.getLookups())
    expect(l.cuisines).toHaveLength(21)
    expect(l.priceRanges).toHaveLength(4)
    expect(l.businessTypes).toHaveLength(4)
    expect(new Set(l.cuisines.map((c) => c.code)).size).toBe(21)
  })

  it('sorts cuisines by nameEn ascending', async () => {
    const l = await firstValueFrom(svc.getLookups())
    const names = l.cuisines.map((c) => c.nameEn)
    expect(names).toEqual([...names].sort())
    expect(names[0]).toBe('American')
    expect(names[names.length - 1]).toBe('Yemeni / Hadrami')
  })

  it('returns price ranges cheapest first with string codes', async () => {
    const l = await firstValueFrom(svc.getLookups())
    expect(l.priceRanges.map((p) => p.code)).toEqual(['$', '$$', '$$$', '$$$$'])
    expect(l.priceRanges.map((p) => p.nameEn)).toEqual([
      'Cheap',
      'Moderate',
      'Expensive',
      'Luxury'
    ])
    expect(l.priceRanges[0].nameAr).toBe('رخيص')
  })

  it('returns business types in seed order with both names', async () => {
    const l = await firstValueFrom(svc.getLookups())
    expect(l.businessTypes.map((b) => b.code)).toEqual([
      'Restaurant',
      'CloudKitchen',
      'Individual',
      'Cafe'
    ])
    expect(l.businessTypes[1]).toEqual({
      code: 'CloudKitchen',
      nameEn: 'Cloud Kitchen',
      nameAr: 'مطبخ سحابي'
    })
  })

  it('carries the real seed names (EGYPTIAN and MEXICAN)', async () => {
    const l = await firstValueFrom(svc.getLookups())
    const by = (c: string) => l.cuisines.find((x) => x.code === c)
    expect(by('EGYPTIAN')).toEqual({
      code: 'EGYPTIAN',
      nameEn: 'Egyptian',
      nameAr: 'مصري'
    })
    expect(by('MEXICAN')?.nameAr).toBe('مكسيكي')
    expect(by('YEMENI_HADRAMI')?.nameEn).toBe('Yemeni / Hadrami')
  })

  it('returns the cached lists again while the ETag matches', async () => {
    const first = await firstValueFrom(svc.getLookups())
    const second = await firstValueFrom(svc.getLookups())
    expect(second).toBe(first)
  })

  it('is guarded by the dashboard failure switch', async () => {
    mockStore<boolean>('dashboardFail').set(true)
    const err = await firstValueFrom(svc.getLookups()).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect((err as ApiError).status).toBe(500)
  })
})
