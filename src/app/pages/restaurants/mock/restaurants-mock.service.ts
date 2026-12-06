import { Injectable, inject } from '@angular/core'
import { Observable } from 'rxjs'
import { mockGuard } from '@core/mocks/mock-failure-guard'
import { SA_MOCK_LATENCY, respond } from '@core/mocks/mock-latency'
import { assertValidRange } from '@core/mocks/mock-range'
import { fail, serverError } from '@core/mocks/mock-responses'
import { loadRestaurantDetails } from '@core/mocks/seed/restaurant-details-store'
import { getFinancialsSeed } from '@core/mocks/seed/restaurant-financials-seed'
import {
  RESTAURANTS_SEED,
  SeedRestaurant,
  findSeedRestaurant
} from '@core/mocks/seed/restaurants-seed'
import { normalizeArabic } from '@core/restaurant-options/arabic-normalize'
import { cairoDateOf } from '@core/time/cairo-time'
import {
  Basics,
  Branch,
  Device,
  RestaurantDetails
} from '../restaurant-details.types'
import { Financials } from '../restaurant-financials.types'
import {
  RESTAURANT_SORT_COLUMNS,
  RestaurantListItem,
  RestaurantsApi,
  RestaurantsPage,
  RestaurantsQuery
} from '../restaurants-api.types'

export const MAX_Q_LENGTH = 100
export const MAX_PAGE_SIZE = 50
/** The cap of each financials list. */
export const FINANCIALS_CAP = 1000

function invalid(field: string): never {
  throw fail('SuperAdmin.Validation.Failed', 400, [
    { code: field, message: 'SuperAdmin.Validation.Failed' }
  ])
}

/** A bad `sortBy` or `sortDir`: `error.code` is the property name itself. */
function invalidSort(field: 'sortBy' | 'sortDir'): never {
  throw fail(field, 400, [{ code: field, message: field }])
}

const isFailing = (r: SeedRestaurant): boolean => r.reserved === 'failing'

/** Sort key: normalised English name, falling back to the Arabic one. */
const sortName = (r: SeedRestaurant): string =>
  normalizeArabic(r.nameEn ?? r.nameAr ?? '')

const round2 = (n: number): number => Math.round(n * 100) / 100

/**
 * Explicit whitelist of the details DTO: only the contract fields are copied,
 * so nothing else a seed might carry can reach the page.
 */
function toBasics(b: Basics): Basics {
  return {
    nameAr: b.nameAr,
    nameEn: b.nameEn,
    descriptionAr: b.descriptionAr,
    descriptionEn: b.descriptionEn,
    logoUrl: b.logoUrl,
    callCenterNumber: b.callCenterNumber,
    facebook: b.facebook,
    instagram: b.instagram,
    x: b.x,
    youtube: b.youtube,
    snapchat: b.snapchat,
    tiktok: b.tiktok,
    cuisine: b.cuisine,
    priceRange: b.priceRange,
    businessType: b.businessType,
    domain: b.domain,
    subdomain: b.subdomain,
    orderingSettings: {
      offersDelivery: b.orderingSettings.offersDelivery,
      offersPickup: b.orderingSettings.offersPickup,
      paymentTiming: b.orderingSettings.paymentTiming,
      payFirstHoldMinutes: b.orderingSettings.payFirstHoldMinutes
    }
  }
}

function toBranch(b: Branch): Branch {
  return {
    id: b.id,
    nameAr: b.nameAr,
    name: b.name,
    address: b.address,
    addressAr: b.addressAr,
    phoneNumber: b.phoneNumber,
    alternativePhoneNumber: b.alternativePhoneNumber,
    cityName: b.cityName,
    cityNameAr: b.cityNameAr,
    governerateName: b.governerateName,
    governerateNameAr: b.governerateNameAr,
    countryName: b.countryName,
    countryNameAr: b.countryNameAr,
    isMain: b.isMain,
    isDisabled: b.isDisabled,
    isOnlineOrderingDisabled: b.isOnlineOrderingDisabled,
    isPickupDisabled: b.isPickupDisabled,
    isDeliveryDisabled: b.isDeliveryDisabled,
    isBusy: b.isBusy,
    latitude: b.latitude,
    longitude: b.longitude,
    workSchedule: b.workSchedule.map((d) => ({
      day: d.day,
      from: d.from,
      to: d.to,
      is24Hours: d.is24Hours
    })),
    delivery: {
      enableDeliveryAmountService: b.delivery.enableDeliveryAmountService,
      deliveryServiceAmount: b.delivery.deliveryServiceAmount,
      maximumDeliveryDistance: b.delivery.maximumDeliveryDistance
    },
    deliveryZones: b.deliveryZones.map((z) => ({
      id: z.id,
      name: z.name,
      isExcluded: z.isExcluded,
      coordinates: z.coordinates.map((c) => ({
        latitude: c.latitude,
        longitude: c.longitude
      }))
    }))
  }
}

function toDevice(d: Device): Device {
  return {
    id: d.id,
    name: d.name,
    appType: d.appType,
    deviceType: d.deviceType,
    model: d.model,
    os: d.os,
    osVersion: d.osVersion,
    appVersion: d.appVersion,
    lastSeenAt: d.lastSeenAt,
    isActive: d.isActive,
    activatedAt: d.activatedAt,
    deactivatedAt: d.deactivatedAt
  }
}

function toDetails(d: RestaurantDetails): RestaurantDetails {
  return {
    id: d.id,
    isActive: d.isActive,
    basics: toBasics(d.basics),
    settings: {
      currency: d.settings.currency,
      enableTax: d.settings.enableTax,
      taxRatePercent: d.settings.taxRatePercent,
      enableOnlinePayment: d.settings.enableOnlinePayment,
      enableCashOnDelivery: d.settings.enableCashOnDelivery,
      restaurantUnderConstruction: d.settings.restaurantUnderConstruction
    },
    branches: d.branches.map(toBranch),
    currentPlan: d.currentPlan
      ? {
          productNameAr: d.currentPlan.productNameAr,
          productNameEn: d.currentPlan.productNameEn,
          isPaid: d.currentPlan.isPaid
        }
      : null,
    menuCounts: {
      items: d.menuCounts.items,
      categories: d.menuCounts.categories
    },
    devices: d.devices.map(toDevice)
  }
}

/** Mock `Restaurants/List`, `{id}/Details` and `{id}/Financials`. */
@Injectable({ providedIn: 'root' })
export class RestaurantsMockService implements RestaurantsApi {
  private readonly latency = inject(SA_MOCK_LATENCY)

  getList(query: RestaurantsQuery): Observable<RestaurantsPage> {
    return respond(() => {
      mockGuard('dashboard', 'Restaurants.getList')
      const pageNumber = query.pageNumber ?? 1
      const pageSize = query.pageSize ?? 10
      if (
        !Number.isInteger(pageNumber) ||
        pageNumber < 1 ||
        !Number.isInteger(pageSize) ||
        pageSize < 1 ||
        pageSize > MAX_PAGE_SIZE
      ) {
        throw fail('SuperAdmin.Paging.Invalid', 400)
      }
      const q = (query.q ?? '').trim()
      if (q.length > MAX_Q_LENGTH) invalid('q')
      if (
        query.sortBy !== undefined &&
        !RESTAURANT_SORT_COLUMNS.includes(query.sortBy)
      ) {
        invalidSort('sortBy')
      }
      if (
        query.sortDir !== undefined &&
        query.sortDir !== 'asc' &&
        query.sortDir !== 'desc'
      ) {
        invalidSort('sortDir')
      }
      const needle = normalizeArabic(q)
      const matches = RESTAURANTS_SEED.filter((r) => {
        if (!needle) return true
        const hay = `${normalizeArabic(r.nameEn ?? '')}\n${normalizeArabic(r.nameAr ?? '')}`
        return hay.includes(needle)
      }).sort((a, b) => {
        const dir = query.sortDir === 'desc' ? -1 : 1
        if (query.sortBy === 'branchCount') {
          const d = this.branchCountOf(a) - this.branchCountOf(b)
          if (d !== 0) return d * dir
        } else if (query.sortBy === 'isActive') {
          const d = Number(this.isActiveOf(a)) - Number(this.isActiveOf(b))
          if (d !== 0) return d * dir
        } else if (query.sortBy === 'name') {
          const x = sortName(a)
          const y = sortName(b)
          if (x !== y) return (x < y ? -1 : 1) * dir
        }
        // Default order and tie-break: name, then id (always ascending).
        const x = sortName(a)
        const y = sortName(b)
        if (x !== y) return x < y ? -1 : 1
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
      })
      const start = (pageNumber - 1) * pageSize
      return {
        items: matches
          .slice(start, start + pageSize)
          .map((r) => this.toItem(r)),
        pageNumber,
        pageSize,
        totalCount: matches.length
      }
    }, this.latency)
  }

  getDetails(id: string): Observable<RestaurantDetails> {
    return respond(() => {
      mockGuard('dashboard', 'Restaurants.getDetails')
      const seed = findSeedRestaurant(id)
      const details = loadRestaurantDetails(id)
      if (!seed || !details) throw fail('Restaurant.NotFound', 404)
      // One call: the six sections succeed or fail together.
      if (isFailing(seed)) throw serverError()
      return toDetails(details)
    }, this.latency)
  }

  getFinancials(id: string, from: string, to: string): Observable<Financials> {
    return respond(() => {
      mockGuard('dashboard', 'Restaurants.getFinancials')
      assertValidRange(from, to)
      const seed = findSeedRestaurant(id)
      const history = getFinancialsSeed(id)
      if (!seed || !history) throw fail('Restaurant.NotFound', 404)
      if (isFailing(seed)) throw serverError()
      const shifts = history.shifts.filter((s) => {
        const day = cairoDateOf(s.openedAt)
        return day >= from && day <= to
      })
      const expenses = history.expenses.filter(
        (e) => e.date >= from && e.date <= to
      )
      return {
        from,
        to,
        currency: history.currency,
        shifts: shifts.slice(0, FINANCIALS_CAP),
        expenses: expenses.slice(0, FINANCIALS_CAP),
        // Totals cover the WHOLE range, not just the capped lists.
        totals: {
          shiftCount: shifts.length,
          totalSales: round2(
            shifts.reduce((sum, s) => sum + s.cashSales + s.nonCashSales, 0)
          ),
          expensesTotal: round2(expenses.reduce((sum, e) => sum + e.amount, 0))
        },
        isTruncated:
          shifts.length > FINANCIALS_CAP || expenses.length > FINANCIALS_CAP
      }
    }, this.latency)
  }

  /** Derived from the details seed so the list and the details agree. */
  private branchCountOf(r: SeedRestaurant): number {
    return loadRestaurantDetails(r.id)?.branches.length ?? r.branches.length
  }

  private isActiveOf(r: SeedRestaurant): boolean {
    return loadRestaurantDetails(r.id)?.isActive ?? r.isActive
  }

  private toItem(r: SeedRestaurant): RestaurantListItem {
    const d = loadRestaurantDetails(r.id)
    return {
      id: r.id,
      nameAr: r.nameAr,
      nameEn: r.nameEn,
      logoUrl: d?.basics.logoUrl ?? null,
      planNameAr: d?.currentPlan?.productNameAr ?? null,
      planNameEn: d?.currentPlan?.productNameEn ?? null,
      isPaid: d?.currentPlan?.isPaid ?? false,
      isActive: d?.isActive ?? r.isActive,
      branchCount: d?.branches.length ?? r.branches.length
    }
  }
}
