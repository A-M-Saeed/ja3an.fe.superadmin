import { Injectable, inject } from '@angular/core'
import { Observable } from 'rxjs'
import { mockNow } from '@core/mocks/mock-clock'
import { mockGuard } from '@core/mocks/mock-failure-guard'
import { SA_MOCK_LATENCY, respond } from '@core/mocks/mock-latency'
import { assertValidRange, mockToday } from '@core/mocks/mock-range'
import { fail, serverError } from '@core/mocks/mock-responses'
import { createSeededRandom } from '@core/mocks/seeded-random'
import {
  RESTAURANTS_SEED,
  SeedRestaurant,
  findSeedRestaurant
} from '@core/mocks/seed/restaurants-seed'
import { cairoTimeOf } from '@core/time/cairo-time'
import {
  MAX_RESTAURANT_LINES,
  ApiKpi,
  ApiKpis,
  ApiSeriesPoint,
  ApiSplit,
  DashboardQuery,
  HeatmapResult,
  OperationsResult,
  OverviewResult,
  RankedRestaurant,
  RestaurantsRankingResult,
  RestaurantsRevenueApi,
  TopItem,
  TopItemsResult
} from '../restaurants-revenue-api.types'
import { daysOf, isHourly, previousRange } from '../restaurants-revenue.period'
import { MockOrder, menuOf, ordersOn } from './restaurants-revenue-mock.data'

export const MAX_RESTAURANT_IDS = 200
export const MAX_BRANCH_IDS = 50
export const RANKING_LIMIT = 50
export const TOP_ITEMS_LIMIT = 5

const CURRENCY = /^[A-Z]{3}$/
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const cents = (n: number): number => Math.round(n * 100)
const money = (c: number): number => c / 100
const round1 = (n: number): number => Math.round(n * 10) / 10

function invalid(field: string): never {
  throw fail('SuperAdmin.Validation.Failed', 400, [
    { code: field, message: 'SuperAdmin.Validation.Failed' }
  ])
}

interface Dated {
  date: string
  order: MockOrder
}

const isSale = (d: Dated): boolean => d.order.kind === 'sale'

function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2
    ? sorted[mid]
    : Math.round((sorted[mid - 1] + sorted[mid]) / 2)
}

function change(current: number, previous: number): number | null {
  return previous === 0 ? null : round1(((current - previous) / previous) * 100)
}

function kpi(current: number, previous: number): ApiKpi {
  return { current, previous, changePercent: change(current, previous) }
}

/** Revenue and order count of the sale orders, in cents. */
function totals(rows: readonly Dated[]): { revenue: number; orders: number } {
  let revenue = 0
  let orders = 0
  for (const d of rows) {
    if (!isSale(d)) continue
    revenue += cents(d.order.amount)
    orders += 1
  }
  return { revenue, orders }
}

/**
 * Mock `GET SuperAdmin/Dashboard/*` (proposed contract). Revenue = sale
 * orders only (cancelled, rejected and test orders never count); refunds are
 * reported apart and never netted. Nothing is ever converted between
 * currencies: only restaurants of the requested currency take part.
 */
@Injectable({ providedIn: 'root' })
export class RestaurantsRevenueMockService implements RestaurantsRevenueApi {
  private readonly latency = inject(SA_MOCK_LATENCY)

  getOverview(query: DashboardQuery): Observable<OverviewResult> {
    return this.call('Overview.get', query, () => this.overview(query))
  }

  getOperations(query: DashboardQuery): Observable<OperationsResult> {
    return this.call('Operations.get', query, () => this.operations(query))
  }

  getHeatmap(query: DashboardQuery): Observable<HeatmapResult> {
    return this.call('Heatmap.get', query, () => this.heatmap(query))
  }

  getTopItems(query: DashboardQuery): Observable<TopItemsResult> {
    return this.call('TopItems.get', query, () => this.topItems(query))
  }

  getRestaurantsRanking(
    query: DashboardQuery
  ): Observable<RestaurantsRankingResult> {
    return this.call('RestaurantsRanking.get', query, () => this.ranking(query))
  }

  private call<T>(
    name: string,
    query: DashboardQuery,
    work: () => T
  ): Observable<T> {
    return respond(() => {
      mockGuard('dashboard', `RestaurantsRevenue.${name}`)
      this.validate(query)
      return work()
    }, this.latency)
  }

  /** The server's checks, in the order of the contract. */
  private validate(query: DashboardQuery): SeedRestaurant[] {
    const currency = query.currency ?? 'EGP'
    if (!CURRENCY.test(currency)) invalid('currency')
    const restaurantIds = query.restaurantIds ?? []
    const branchIds = query.branchIds ?? []
    if (restaurantIds.some((id) => !GUID.test(id))) invalid('restaurantIds')
    if (new Set(restaurantIds).size !== restaurantIds.length) {
      invalid('restaurantIds')
    }
    if (branchIds.some((id) => !GUID.test(id))) invalid('branchIds')

    assertValidRange(query.from, query.to)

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
    return picked
  }

  private selection(query: DashboardQuery): SeedRestaurant[] {
    const picked = (query.restaurantIds ?? []).map(
      (id) => findSeedRestaurant(id) as SeedRestaurant
    )
    return picked.length
      ? picked
      : RESTAURANTS_SEED.filter(
          (r) => r.currency === query.currency && r.reserved !== 'failing'
        )
  }

  private ordersIn(
    restaurant: SeedRestaurant,
    range: { from: string; to: string },
    branchFilter: Set<string> | null
  ): Dated[] {
    const out: Dated[] = []
    for (const date of daysOf(range)) {
      for (const order of ordersOn(restaurant, date)) {
        if (
          branchFilter &&
          !(order.branchId !== null && branchFilter.has(order.branchId))
        ) {
          continue
        }
        out.push({ date, order })
      }
    }
    return out
  }

  private branchFilter(query: DashboardQuery): Set<string> | null {
    return query.branchIds?.length ? new Set(query.branchIds) : null
  }

  /** Orders of the whole selection in one period. */
  private selectionOrders(
    query: DashboardQuery,
    range: { from: string; to: string }
  ): Dated[] {
    const filter = this.branchFilter(query)
    return this.selection(query).flatMap((r) => this.ordersIn(r, range, filter))
  }

  // Overview

  private overview(query: DashboardQuery): OverviewResult {
    const range = { from: query.from, to: query.to }
    const prevRange = previousRange(range)
    const hourly = isHourly(range)
    const today = mockToday()
    const comparedUntil = hourly && range.from === today ? this.nowIso() : null
    const nowHour = comparedUntil ? Number(comparedUntil.slice(11, 13)) : null

    const selection = this.selection(query)
    const filter = this.branchFilter(query)
    const perCurrent = selection.map((r) => this.ordersIn(r, range, filter))
    const perPrevious = selection.map((r) =>
      this.ordersIn(r, prevRange, filter)
    )
    const current = perCurrent.flat()
    const previous = perPrevious.flat()

    const seriesOf = (
      rows: Dated[],
      cutoff: number | null,
      divisor = 1
    ): ApiSeriesPoint[] => {
      const buckets = new Map<string, { revenue: number; orders: number }>()
      for (const d of rows) {
        if (!isSale(d)) continue
        const hour = d.order.hour
        if (cutoff !== null && hour >= cutoff) continue
        const key = hourly
          ? `${d.date}T${String(hour).padStart(2, '0')}:00`
          : d.date
        const at = buckets.get(key) ?? { revenue: 0, orders: 0 }
        at.revenue += cents(d.order.amount)
        at.orders += 1
        buckets.set(key, at)
      }
      return [...buckets.entries()]
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([bucket, v]) => ({
          bucket,
          orders: round1(v.orders / divisor),
          revenue: money(Math.round(v.revenue / divisor))
        }))
    }

    const cur = totals(current)
    const prev = totals(previous)
    const kpis: ApiKpis = this.kpisOf(cur, prev)

    const withSales = selection.filter(
      (_, i) => totals(perCurrent[i]).orders > 0
    )

    return {
      period: {
        from: range.from,
        to: range.to,
        previousFrom: prevRange.from,
        previousTo: prevRange.to,
        granularity: hourly ? 'hour' : 'day',
        timeZone: 'Africa/Cairo',
        comparedUntil
      },
      currency: query.currency,
      restaurantCount: withSales.length,
      kpis,
      series: {
        granularity: hourly ? 'hour' : 'day',
        current: seriesOf(current, null),
        previous: seriesOf(previous, nowHour),
        ...this.restaurantLines(query, selection, perCurrent, seriesOf)
      },
      channels: this.splits(current, (o) => o.channel),
      orderTypes: this.splits(current, (o) => o.type),
      payments: this.payments(current),
      platformAverage: this.average(query, range, prevRange, hourly, nowHour)
    }
  }

  /**
   * One line per selected restaurant, only for 2 or more: the top 6 by revenue
   * in the period, highest first (`byRestaurantTruncated` / `totalSelected`
   * tell the page when the rest was cut).
   */
  private restaurantLines(
    query: DashboardQuery,
    selection: SeedRestaurant[],
    perCurrent: Dated[][],
    seriesOf: (rows: Dated[], cutoff: number | null) => ApiSeriesPoint[]
  ): Pick<
    OverviewResult['series'],
    'byRestaurant' | 'byRestaurantTruncated' | 'totalSelected'
  > {
    if ((query.restaurantIds ?? []).length < 2) return {}
    const ranked = selection
      .map((restaurant, i) => ({
        restaurant,
        rows: perCurrent[i],
        revenue: totals(perCurrent[i]).revenue
      }))
      .sort((a, b) => b.revenue - a.revenue)
    return {
      byRestaurant: ranked.slice(0, MAX_RESTAURANT_LINES).map((r) => ({
        restaurantId: r.restaurant.id,
        name: r.restaurant.nameEn ?? '',
        nameAr: r.restaurant.nameAr ?? '',
        current: seriesOf(r.rows, null)
      })),
      byRestaurantTruncated: ranked.length > MAX_RESTAURANT_LINES,
      totalSelected: ranked.length
    }
  }

  private kpisOf(
    cur: { revenue: number; orders: number },
    prev: { revenue: number; orders: number }
  ): ApiKpis {
    const avg = (t: { revenue: number; orders: number }): number =>
      t.orders ? money(Math.round(t.revenue / t.orders)) : 0
    return {
      revenue: kpi(money(cur.revenue), money(prev.revenue)),
      orders: kpi(cur.orders, prev.orders),
      averageOrder: kpi(avg(cur), avg(prev))
    }
  }

  /**
   * Average per restaurant over every restaurant of the currency with sales
   * greater than 0 in the period (the selected ones included): revenue and
   * orders = total / count, average order = total revenue / total orders.
   */
  private average(
    query: DashboardQuery,
    range: { from: string; to: string },
    prevRange: { from: string; to: string },
    hourly: boolean,
    nowHour: number | null
  ): OverviewResult['platformAverage'] {
    const all = RESTAURANTS_SEED.filter(
      (r) => r.currency === query.currency && r.reserved !== 'failing'
    )
    const inPeriod = (r: { from: string; to: string }): Dated[][] =>
      all
        .map((restaurant) => this.ordersIn(restaurant, r, null))
        .filter((rows) => totals(rows).orders > 0)
    const curSets = inPeriod(range)
    const prevSets = inPeriod(prevRange)
    const n = curSets.length
    const np = prevSets.length
    const cur = totals(curSets.flat())
    const prev = totals(prevSets.flat())
    const per = (t: { revenue: number; orders: number }, count: number) => ({
      revenue: count ? money(Math.round(t.revenue / count)) : 0,
      orders: count ? round1(t.orders / count) : 0
    })
    const pc = per(cur, n)
    const pp = per(prev, np)
    const averageOrder = (t: { revenue: number; orders: number }): number =>
      t.orders ? money(Math.round(t.revenue / t.orders)) : 0

    const seriesOf = (
      sets: Dated[][],
      cutoff: number | null
    ): ApiSeriesPoint[] => {
      const count = sets.length
      if (count === 0) return []
      const buckets = new Map<string, { revenue: number; orders: number }>()
      for (const d of sets.flat()) {
        if (!isSale(d)) continue
        if (cutoff !== null && d.order.hour >= cutoff) continue
        const key = hourly
          ? `${d.date}T${String(d.order.hour).padStart(2, '0')}:00`
          : d.date
        const at = buckets.get(key) ?? { revenue: 0, orders: 0 }
        at.revenue += cents(d.order.amount)
        at.orders += 1
        buckets.set(key, at)
      }
      return [...buckets.entries()]
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([bucket, v]) => ({
          bucket,
          orders: round1(v.orders / count),
          revenue: money(Math.round(v.revenue / count))
        }))
    }

    return {
      restaurantCount: n,
      kpis: {
        revenue: kpi(pc.revenue, pp.revenue),
        orders: kpi(pc.orders, pp.orders),
        averageOrder: kpi(averageOrder(cur), averageOrder(prev))
      },
      series: {
        current: seriesOf(curSets, null),
        previous: seriesOf(prevSets, nowHour)
      }
    }
  }

  private splits(
    rows: readonly Dated[],
    keyOf: (o: MockOrder) => string
  ): ApiSplit[] {
    const map = new Map<string, { orders: number; revenue: number }>()
    for (const d of rows) {
      if (!isSale(d)) continue
      const key = keyOf(d.order)
      const at = map.get(key) ?? { orders: 0, revenue: 0 }
      at.orders += 1
      at.revenue += cents(d.order.amount)
      map.set(key, at)
    }
    const total = [...map.values()].reduce((s, v) => s + v.orders, 0)
    return [...map.entries()].map(([key, v]) => ({
      key,
      orders: v.orders,
      revenue: money(v.revenue),
      share: total ? round1((v.orders / total) * 100) : 0
    }))
  }

  private payments(rows: readonly Dated[]): OverviewResult['payments'] {
    const part = { orders: 0, amount: 0 }
    const acc = {
      Online: { ...part },
      Cash: { ...part },
      Other: { ...part }
    }
    const refunded = { orders: 0, amount: 0 }
    for (const d of rows) {
      if (!isSale(d)) continue
      const p = acc[d.order.payment]
      p.orders += 1
      p.amount += cents(d.order.amount)
      if (d.order.refund > 0) {
        refunded.orders += 1
        refunded.amount += cents(d.order.refund)
      }
    }
    const out = (p: { orders: number; amount: number }) => ({
      orders: p.orders,
      amount: money(p.amount)
    })
    return {
      online: out(acc.Online),
      cash: out(acc.Cash),
      other: acc.Other.orders > 0 ? out(acc.Other) : null,
      refunded: out(refunded)
    }
  }

  private nowIso(): string {
    const today = mockToday()
    return `${today}T${cairoTimeOf(mockNow())}:00+02:00`
  }

  // Operations

  private operations(query: DashboardQuery): OperationsResult {
    const rows = this.selectionOrders(query, {
      from: query.from,
      to: query.to
    })
    const accepted = rows.filter(isSale)
    const rejected = rows.filter((d) => d.order.kind === 'rejected')
    const decided = accepted.length + rejected.length
    const reasons = new Map<string, number>()
    for (const d of rejected) {
      const reason = d.order.rejectReason ?? 'Other'
      reasons.set(reason, (reasons.get(reason) ?? 0) + 1)
    }
    const pct = (n: number): number | null =>
      decided ? round1((n / decided) * 100) : null
    const selection = this.selection(query)
    const rnd = createSeededRandom(
      selection.length * 7919 + Number(mockToday().replace(/-/g, ''))
    )
    const scale = Math.max(1, Math.round(Math.sqrt(selection.length)))
    return {
      decided,
      accepted: accepted.length,
      rejected: rejected.length,
      acceptedPercent: pct(accepted.length),
      rejectedPercent: pct(rejected.length),
      topRejectionReasons: [...reasons.entries()]
        .map(([reason, count]) => ({ reason, count }))
        .sort((a, b) => b.count - a.count || (a.reason < b.reason ? -1 : 1))
        .slice(0, 3),
      medianAcceptSeconds: median(
        accepted.map((d) => d.order.acceptSeconds ?? 0)
      ),
      medianCompleteSeconds: median(
        accepted.map((d) => d.order.completeSeconds ?? 0)
      ),
      live: {
        pendingNow: rnd.int(0, 2 * scale),
        awaitingCompletion: rnd.int(1, 4 * scale),
        refundIssues: rnd.int(0, 1)
      }
    }
  }

  // Heatmap

  private heatmap(query: DashboardQuery): HeatmapResult {
    const grid = Array.from({ length: 7 }, () => new Array<number>(24).fill(0))
    let total = 0
    let max = 0
    for (const d of this.selectionOrders(query, {
      from: query.from,
      to: query.to
    })) {
      if (!isSale(d)) continue
      const weekday = new Date(`${d.date}T00:00:00Z`).getUTCDay()
      const n = ++grid[weekday][d.order.hour]
      total += 1
      if (n > max) max = n
    }
    return {
      days: grid.map((hours, weekday) => ({ weekday, hours })),
      maxOrders: max,
      totalOrders: total
    }
  }

  // Top items

  private topItems(query: DashboardQuery): TopItemsResult {
    if ((query.restaurantIds ?? []).length !== 1) {
      throw fail('SuperAdmin.Dashboard.TopItemsRequireSingleRestaurant', 400)
    }
    const restaurant = this.selection(query)[0]
    const menu = new Map(menuOf(restaurant).map((m) => [m.id, m]))
    const range = { from: query.from, to: query.to }
    const filter = this.branchFilter(query)
    const tally = (rows: Dated[]) => {
      const map = new Map<string, { orders: number; revenue: number }>()
      for (const d of rows) {
        if (!isSale(d)) continue
        for (const line of d.order.lines) {
          const at = map.get(line.itemId) ?? { orders: 0, revenue: 0 }
          at.orders += 1
          at.revenue += cents(line.qty * line.price)
          map.set(line.itemId, at)
        }
      }
      return map
    }
    const cur = tally(this.ordersIn(restaurant, range, filter))
    const prev = tally(this.ordersIn(restaurant, previousRange(range), filter))
    const items: TopItem[] = [...cur.entries()]
      .map(([itemId, v]) => {
        const item = menu.get(itemId)
        const before = prev.get(itemId) ?? { orders: 0, revenue: 0 }
        return {
          itemId,
          name: item?.nameEn ?? itemId,
          nameAr: item?.nameAr ?? itemId,
          imageUrl: null,
          orders: v.orders,
          revenue: money(v.revenue),
          previousOrders: before.orders,
          previousRevenue: money(before.revenue),
          ordersChangePercent: change(v.orders, before.orders)
        }
      })
      .sort((a, b) => b.orders - a.orders || (a.name < b.name ? -1 : 1))
      .slice(0, TOP_ITEMS_LIMIT)
    return { items }
  }

  // Restaurants ranking

  private ranking(query: DashboardQuery): RestaurantsRankingResult {
    const range = { from: query.from, to: query.to }
    const prevRange = previousRange(range)
    const filter = this.branchFilter(query)
    const restaurants: RankedRestaurant[] = this.selection(query)
      .map((r) => {
        const cur = this.ordersIn(r, range, filter)
        const prev = totals(this.ordersIn(r, prevRange, filter))
        const t = totals(cur)
        return {
          restaurantId: r.id,
          nameAr: r.nameAr,
          nameEn: r.nameEn,
          orders: t.orders,
          revenue: money(t.revenue),
          averageOrder: t.orders ? money(Math.round(t.revenue / t.orders)) : 0,
          medianAcceptSeconds: median(
            cur.filter(isSale).map((d) => d.order.acceptSeconds ?? 0)
          ),
          previousRevenue: money(prev.revenue),
          revenueChangePercent: change(t.revenue, prev.revenue)
        }
      })
      .filter((r) => r.orders > 0)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, RANKING_LIMIT)
    return { restaurants }
  }
}
