import { Injectable, inject } from '@angular/core'
import { Observable } from 'rxjs'
import { mockGuard } from '@core/mocks/mock-failure-guard'
import { SA_MOCK_LATENCY, respond } from '@core/mocks/mock-latency'
import { assertValidRange } from '@core/mocks/mock-range'
import { fail, serverError } from '@core/mocks/mock-responses'
import {
  RESTAURANTS_SEED,
  SeedRestaurant,
  findSeedRestaurant
} from '@core/mocks/seed/restaurants-seed'
import { addDays, diffDays } from '@core/time/cairo-time'
import {
  RestaurantsSalesApi,
  SalesLine,
  SalesRequest,
  SalesResult
} from '../restaurants-sales-api.types'
import { salesDay } from './restaurants-sales-mock.data'
import { SalesCandidate, selectSalesLines } from './sales-lines'

export const MAX_RESTAURANT_IDS = 200
export const MAX_BRANCH_IDS = 50

const CURRENCY = /^[A-Z]{3}$/
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const toMoney = (cents: number): number => cents / 100
const cents = (n: number): number => Math.round(n * 100)
const sum = (values: readonly number[]): number =>
  values.reduce((a, b) => a + b, 0)

/** One restaurant's figures in integer cents, one value per label. */
interface Figures extends SalesCandidate {
  restaurant: SeedRestaurant
  salesCents: number[]
  netCents: number[]
}

function invalid(field: string): never {
  throw fail('SuperAdmin.Validation.Failed', 400, [
    { code: field, message: 'SuperAdmin.Validation.Failed' }
  ])
}

function hourLabels(): string[] {
  return Array.from(
    { length: 24 },
    (_, h) => `${String(h).padStart(2, '0')}:00`
  )
}

function dayLabels(from: string, to: string): string[] {
  const days = diffDays(to, from) + 1
  return Array.from({ length: days }, (_, i) => addDays(from, i))
}

/**
 * Mock `POST SuperAdmin/Dashboard/RestaurantsSales`.
 *
 * Sales = every order that is neither cancelled nor a test order. Net sales
 * = sales - refunds - recorded expenses, each in its own day or hour (may be
 * negative). Nothing is ever converted between currencies: only restaurants
 * of the requested currency take part.
 */
@Injectable({ providedIn: 'root' })
export class RestaurantsSalesMockService implements RestaurantsSalesApi {
  private readonly latency = inject(SA_MOCK_LATENCY)

  getSales(request: SalesRequest): Observable<SalesResult> {
    return respond(() => {
      mockGuard('dashboard', 'RestaurantsSales.getSales')
      return this.compute(request)
    }, this.latency)
  }

  private compute(request: SalesRequest): SalesResult {
    const currency = request.currency ?? 'EGP'
    if (!CURRENCY.test(currency)) invalid('currency')
    const restaurantIds = request.restaurantIds ?? []
    const branchIds = request.branchIds ?? []
    if (restaurantIds.some((id) => !GUID.test(id))) invalid('restaurantIds')
    if (new Set(restaurantIds).size !== restaurantIds.length) {
      invalid('restaurantIds')
    }
    if (branchIds.some((id) => !GUID.test(id))) invalid('branchIds')

    assertValidRange(request.from, request.to)

    if (
      restaurantIds.length > MAX_RESTAURANT_IDS ||
      branchIds.length > MAX_BRANCH_IDS
    ) {
      throw fail('SuperAdmin.Dashboard.TooManyIds', 400)
    }
    if (branchIds.length > 0 && restaurantIds.length !== 1) {
      throw fail('SuperAdmin.Dashboard.BranchesRequireSingleRestaurant', 400)
    }

    const picked = restaurantIds.map((id) => {
      const r = findSeedRestaurant(id)
      if (!r) throw fail('Restaurant.NotFound', 404)
      return r
    })
    if (picked.some((r) => r.reserved === 'failing')) throw serverError()
    if (picked.some((r) => r.currency !== currency)) {
      throw fail('SuperAdmin.Dashboard.CurrencyMismatch', 400)
    }
    if (branchIds.length > 0) {
      const own = new Set(picked[0].branches.map((b) => b.id))
      if (branchIds.some((id) => !own.has(id))) {
        throw fail('SuperAdmin.Dashboard.BranchNotInRestaurant', 400)
      }
    }

    const selection = picked.length
      ? picked
      : RESTAURANTS_SEED.filter((r) => r.currency === currency)
    const hourly = request.from === request.to
    const labels = hourly ? hourLabels() : dayLabels(request.from, request.to)
    const branchFilter = branchIds.length ? new Set(branchIds) : null

    const figures = selection.map((r) =>
      this.figuresOf(
        r,
        request.from,
        request.to,
        labels.length,
        hourly,
        branchFilter
      )
    )
    const { drawn, averaged } = selectSalesLines(figures, picked.length)

    const series: SalesLine[] = drawn.map((f) => ({
      key: `restaurant:${f.restaurant.id}`,
      kind: 'restaurant',
      restaurantId: f.restaurant.id,
      nameAr: f.restaurant.nameAr,
      nameEn: f.restaurant.nameEn,
      salesPoints: f.salesCents.map(toMoney),
      netSalesPoints: f.netCents.map(toMoney),
      totalSales: f.totalSales,
      totalNetSales: f.totalNetSales
    }))
    if (averaged.length > 0) {
      const n = averaged.length
      // Constant divisor: the sum of the averaged restaurants over `n`.
      const mean = (rows: number[][]): number[] =>
        labels.map((_, i) => Math.round(sum(rows.map((r) => r[i])) / n))
      series.push({
        key: 'average',
        kind: 'average',
        nameAr: null,
        nameEn: null,
        salesPoints: mean(averaged.map((f) => f.salesCents)).map(toMoney),
        netSalesPoints: mean(averaged.map((f) => f.netCents)).map(toMoney),
        totalSales: toMoney(
          Math.round(sum(averaged.map((f) => cents(f.totalSales))) / n)
        ),
        totalNetSales: toMoney(
          Math.round(sum(averaged.map((f) => cents(f.totalNetSales))) / n)
        )
      })
    }

    return {
      currency,
      granularity: hourly ? 'hour' : 'day',
      labels,
      series,
      averageOf: averaged.length,
      // The WHOLE selection, never only the drawn lines.
      totals: {
        sales: toMoney(sum(figures.map((f) => sum(f.salesCents)))),
        netSales: toMoney(sum(figures.map((f) => sum(f.netCents)))),
        restaurantCount: figures.length
      }
    }
  }

  private figuresOf(
    restaurant: SeedRestaurant,
    from: string,
    to: string,
    size: number,
    hourly: boolean,
    branchFilter: Set<string> | null
  ): Figures {
    const salesCents = new Array<number>(size).fill(0)
    const netCents = new Array<number>(size).fill(0)
    const inScope = (branchId: string | null): boolean =>
      !branchFilter || (branchId !== null && branchFilter.has(branchId))
    const days = diffDays(to, from) + 1
    for (let d = 0; d < days; d++) {
      const day = salesDay(restaurant, addDays(from, d))
      const at = (hour: number): number => (hourly ? hour : d)
      for (const o of day.orders) {
        // Cancelled and test orders never count as sales (FR-028).
        if (o.kind !== 'sale' || !inScope(o.branchId)) continue
        salesCents[at(o.hour)] += cents(o.amount)
        netCents[at(o.hour)] += cents(o.amount)
      }
      for (const r of day.refunds) {
        if (inScope(r.branchId)) netCents[at(r.hour)] -= cents(r.amount)
      }
      for (const e of day.expenses) {
        if (inScope(e.branchId)) netCents[at(e.hour)] -= cents(e.amount)
      }
    }
    return {
      id: restaurant.id,
      nameAr: restaurant.nameAr,
      nameEn: restaurant.nameEn,
      totalSales: toMoney(sum(salesCents)),
      totalNetSales: toMoney(sum(netCents)),
      restaurant,
      salesCents,
      netCents
    }
  }
}
