import { Injectable, inject } from '@angular/core'
import { Observable } from 'rxjs'
import { mockGuard } from '@core/mocks/mock-failure-guard'
import { SA_MOCK_LATENCY, respond } from '@core/mocks/mock-latency'
import { assertValidRange } from '@core/mocks/mock-range'
import { addDays, diffDays } from '@core/time/cairo-time'
import {
  RevenueApi,
  RevenueByPaymentType,
  RevenueGranularity,
  RevenuePoint,
  RevenueQuery,
  RevenueSeries,
  RevenueSummary
} from '../revenue-api.types'
import { MockPayment, PAYMENT_TYPES, revenueSeed } from './revenue-mock.data'

const CURRENCY = 'EGP'

const toMoney = (cents: number): number => cents / 100
const cents = (n: number): number => Math.round(n * 100)

/** Day count thresholds of the server-chosen granularity (inclusive days). */
export function granularityFor(from: string, to: string): RevenueGranularity {
  const days = diffDays(to, from) + 1
  if (days <= 31) return 'day'
  if (days <= 120) return 'week'
  return 'month'
}

/** Saturday that starts the Cairo week containing `day`. */
export function weekStart(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay() // Sunday = 0
  return addDays(day, -((dow + 1) % 7))
}

function monthStart(day: string): string {
  return day.slice(0, 8) + '01'
}

/** Bucket start of `day`, clamped to `from` (the last bucket needs no clamp). */
function bucketOf(
  day: string,
  granularity: RevenueGranularity,
  from: string
): string {
  const start =
    granularity === 'day'
      ? day
      : granularity === 'week'
        ? weekStart(day)
        : monthStart(day)
  return start < from ? from : start
}

const emptyTypes = (): RevenueByPaymentType => ({
  newSubscription: 0,
  renewal: 0,
  planChange: 0,
  addOn: 0
})

/**
 * Mock revenue. Every figure is a sum of the per-payment stored values
 * (`amount`, `subtotal`, `taxAmount`), never a rounding of a total (FR-022).
 */
@Injectable({ providedIn: 'root' })
export class RevenueMockService implements RevenueApi {
  private readonly latency = inject(SA_MOCK_LATENCY)

  getSummary(query: RevenueQuery): Observable<RevenueSummary> {
    return respond(() => {
      mockGuard('dashboard', 'Revenue.getSummary')
      assertValidRange(query.from, query.to)
      const { from, to } = query
      const rows = this.paidIn(from, to)
      let incl = 0
      let excl = 0
      let vat = 0
      const payers = new Set<string>()
      for (const p of rows) {
        incl += cents(p.amount)
        excl += cents(p.subtotal)
        vat += cents(p.taxAmount)
        if (p.amount > 0) payers.add(p.restaurantId)
      }
      const failed = revenueSeed().failedAttempts.filter(
        (a) => a.date >= from && a.date <= to
      ).length
      return {
        from,
        to,
        currency: CURRENCY,
        totalInclVat: toMoney(incl),
        totalExclVat: toMoney(excl),
        vatAmount: toMoney(vat),
        payingRestaurants: payers.size,
        failedPaymentAttempts: failed
      }
    }, this.latency)
  }

  getSeries(query: RevenueQuery): Observable<RevenueSeries> {
    return respond(() => {
      mockGuard('dashboard', 'Revenue.getSeries')
      assertValidRange(query.from, query.to)
      const { from, to } = query
      const granularity = granularityFor(from, to)

      // Zero-filled ascending buckets, first clamped to `from`.
      const buckets = new Map<
        string,
        { incl: number; excl: number; types: RevenueByPaymentType }
      >()
      for (let day = from; day <= to; day = addDays(day, 1)) {
        const key = bucketOf(day, granularity, from)
        if (!buckets.has(key)) {
          buckets.set(key, { incl: 0, excl: 0, types: emptyTypes() })
        }
      }
      const totalCents = {
        newSubscription: 0,
        renewal: 0,
        planChange: 0,
        addOn: 0
      }
      for (const p of this.paidIn(from, to)) {
        const key = bucketOf(p.date, granularity, from)
        const b = buckets.get(key)
        if (!b) continue
        b.incl += cents(p.amount)
        b.excl += cents(p.subtotal)
        b.types[p.paymentType] += cents(p.subtotal)
        totalCents[p.paymentType] += cents(p.subtotal)
      }

      const points: RevenuePoint[] = [...buckets.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, b]) => ({
          date,
          inclVat: toMoney(b.incl),
          exclVat: toMoney(b.excl),
          byPaymentType: {
            newSubscription: toMoney(b.types.newSubscription),
            renewal: toMoney(b.types.renewal),
            planChange: toMoney(b.types.planChange),
            addOn: toMoney(b.types.addOn)
          }
        }))
      const paymentTypeTotals = emptyTypes()
      for (const t of PAYMENT_TYPES) {
        paymentTypeTotals[t] = toMoney(totalCents[t])
      }
      return { granularity, currency: CURRENCY, points, paymentTypeTotals }
    }, this.latency)
  }

  private paidIn(from: string, to: string): MockPayment[] {
    return revenueSeed().payments.filter((p) => p.date >= from && p.date <= to)
  }
}
