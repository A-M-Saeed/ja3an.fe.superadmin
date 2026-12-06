import { TestBed } from '@angular/core/testing'
import { Observable, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { RESTAURANTS_API } from './restaurants-api'
import { RestaurantsApi } from './restaurants-api.types'
import { RestaurantDetails } from './restaurant-details.types'
import { RestaurantDetailsStore } from './restaurant-details.store'

const branch = (id: string, name: string) =>
  ({ id, name, nameAr: name }) as unknown as RestaurantDetails['branches'][0]

const detailsOf = (id: string): RestaurantDetails => ({
  id,
  isActive: true,
  basics: {
    nameEn: 'Old',
    orderingSettings: {
      offersDelivery: true,
      offersPickup: true,
      paymentTiming: 'PayLater',
      payFirstHoldMinutes: 30
    }
  },
  settings: {
    currency: 'EGP',
    enableTax: false,
    taxRatePercent: 14,
    enableOnlinePayment: false,
    enableCashOnDelivery: true,
    restaurantUnderConstruction: false
  },
  branches: [branch('b1', 'One'), branch('b2', 'Two')],
  currentPlan: null,
  menuCounts: { items: 3, categories: 1 },
  devices: [
    {
      id: 'd1',
      name: 'Till',
      appType: 'Pos',
      deviceType: 'Pc',
      isActive: true
    }
  ]
})

function setup(fn?: (id: string) => Observable<RestaurantDetails>) {
  const calls: string[] = []
  const api = {
    getDetails(id: string) {
      calls.push(id)
      return fn ? fn(id) : of(detailsOf(id))
    },
    getFinancials: jest.fn()
  } as unknown as RestaurantsApi
  TestBed.configureTestingModule({
    providers: [
      RestaurantDetailsStore,
      { provide: RESTAURANTS_API, useValue: api }
    ]
  })
  return { store: TestBed.inject(RestaurantDetailsStore), calls, api }
}

const err = (code: string, status = 500) =>
  throwError(() => new ApiError({ status, code }))

describe('RestaurantDetailsStore', () => {
  it('loads the six sections with ONE call', () => {
    const { store, calls, api } = setup()
    store.load('r1')
    expect(calls).toEqual(['r1'])
    expect(api.getFinancials).not.toHaveBeenCalled()
    expect(store.basics()?.nameEn).toBe('Old')
    expect(store.settings()?.currency).toBe('EGP')
    expect(store.branches()).toHaveLength(2)
    expect(store.currentPlan()).toBeNull()
    expect(store.hasCurrentPlan()).toBe(false)
    expect(store.menuCounts()).toEqual({ items: 3, categories: 1 })
    expect(store.devices()).toHaveLength(1)
  })

  it('does nothing for the same id and reloads for a new one', () => {
    const { store, calls } = setup()
    store.load('r1')
    store.load('r1')
    expect(calls).toEqual(['r1'])
    store.load('r2')
    expect(calls).toEqual(['r1', 'r2'])
    expect(store.data()?.id).toBe('r2')
  })

  it('shows empty sections', () => {
    const { store } = setup((id) =>
      of({ ...detailsOf(id), branches: [], devices: [] })
    )
    store.load('r1')
    expect(store.hasBranches()).toBe(false)
    expect(store.hasDevices()).toBe(false)
    expect(store.branches()).toEqual([])
  })

  it('fails all six sections together with one error and one Retry', () => {
    let fail = true
    const { store, calls } = setup((id) =>
      fail ? err('Unknown') : of(detailsOf(id))
    )
    store.load('r1')
    expect(store.failed()).toBe(true)
    expect(store.notFound()).toBe(false)
    expect(store.basics()).toBeNull()
    expect(store.branches()).toEqual([])
    fail = false
    store.refresh()
    expect(calls).toEqual(['r1', 'r1'])
    expect(store.failed()).toBe(false)
    expect(store.basics()).not.toBeNull()
  })

  it('allows at most one logo-error refresh per load', () => {
    const { store, calls } = setup()
    store.load('r1')
    store.refreshOnLogoError()
    store.refreshOnLogoError()
    expect(calls).toEqual(['r1', 'r1'])
    store.load('r2')
    store.refreshOnLogoError()
    expect(calls).toEqual(['r1', 'r1', 'r2', 'r2'])
  })

  it('exposes notFound for a 404 Restaurant.NotFound', () => {
    const { store } = setup(() => err('Restaurant.NotFound', 404))
    store.load('x')
    expect(store.notFound()).toBe(true)
    expect(store.failed()).toBe(false)
  })

  describe('patchSection', () => {
    const loaded = () => {
      const s = setup()
      s.store.load('r1')
      return s
    }

    it('merges basics, ordering settings and settings without a reload', () => {
      const { store, calls } = loaded()
      store.patchSection('basics', { nameEn: 'New' }, '2026-11-29T10:00:00Z')
      expect(store.basics()?.nameEn).toBe('New')
      expect(store.basics()?.orderingSettings.offersPickup).toBe(true)
      expect(store.expiresAt()).toBe('2026-11-29T10:00:00Z')
      store.patchSection('orderingSettings', { paymentTiming: 'PayFirst' })
      expect(store.basics()?.orderingSettings.paymentTiming).toBe('PayFirst')
      expect(store.basics()?.orderingSettings.offersDelivery).toBe(true)
      store.patchSection('settings', { currency: 'USD' })
      expect(store.settings()?.currency).toBe('USD')
      expect(store.expiresAt()).toBe('2026-11-29T10:00:00Z')
      expect(calls).toEqual(['r1'])
    })

    it('replaces a branch and a device by id', () => {
      const { store } = loaded()
      store.patchSection('branch', branch('b2', 'Renamed'))
      expect(store.branches().map((b) => b.name)).toEqual(['One', 'Renamed'])
      store.patchSection('device', {
        id: 'd1',
        name: 'Front',
        appType: 'Pos',
        deviceType: 'Pc',
        isActive: false
      })
      expect(store.devices()[0].name).toBe('Front')
      store.patchSection('branch', branch('zzz', 'None'))
      expect(store.branches()).toHaveLength(2)
    })

    it('is a no-op before the details are loaded', () => {
      const { store } = setup()
      expect(() => store.patchSection('basics', { nameEn: 'x' })).not.toThrow()
      expect(store.data()).toBeNull()
    })
  })
})
