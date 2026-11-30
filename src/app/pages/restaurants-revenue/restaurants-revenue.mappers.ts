import {
  ApiKpi,
  ApiPeriod,
  ApiSeriesPoint,
  ApiSplit,
  DashboardQuery,
  HeatmapResult,
  OperationsResult,
  OverviewResult,
  RestaurantsRankingResult,
  TopItemsResult
} from './restaurants-revenue-api.types'
import {
  heatLevel,
  isFiniteNumber,
  percentDelta,
  roundShares,
  shareOf
} from './restaurants-revenue.definitions'
import { daysOf, isHourly, previousRange } from './restaurants-revenue.period'
import type { DateRange } from '@shared/models/period'
import {
  AverageFigure,
  HandlingView,
  HeatmapView,
  OverviewView,
  RestaurantRow,
  RevenueSeries,
  ShareRow,
  TopItemRow
} from './restaurants-revenue.models'

/**
 * The one place that reads server field names. Each `map*` takes a wire
 * response and returns a view model. Missing or malformed fields become zeros
 * or nulls, never exceptions, so one odd field cannot blank a card.
 */

export type CountForm = 'one' | 'two' | 'few' | 'other'

/**
 * The plural form of "N restaurants". Zero and the Arabic "many" (11 to 99)
 * use `other`, the pattern with the singular accusative noun.
 */
export function restaurantCountForm(lang: string, count: number): CountForm {
  const form = new Intl.PluralRules(lang).select(count)
  return form === 'one' || form === 'two' || form === 'few' ? form : 'other'
}

/** Fills `{{count}}` of a plural pattern. */
export function fillCount(pattern: string, count: number): string {
  return pattern.replace(/\{\{\s*count\s*\}\}/g, String(count))
}

const SERIES = [
  'var(--viz-series-1)',
  'var(--viz-series-2)',
  'var(--viz-series-3)'
] as const
const OTHER = 'var(--viz-other)'

interface SplitSpec {
  key: string
  labelKey: string
  color: string
  /** Shown even at zero orders. */
  core: boolean
}

/** Channels in legend order; the platform sells on all four. */
export const CHANNEL_SPECS: readonly SplitSpec[] = [
  {
    key: 'Website',
    labelKey: 'RESTAURANTS_REVENUE.channel.website',
    color: SERIES[0],
    core: true
  },
  {
    key: 'App',
    labelKey: 'RESTAURANTS_REVENUE.channel.app',
    color: SERIES[1],
    core: true
  },
  {
    key: 'QrTable',
    labelKey: 'RESTAURANTS_REVENUE.channel.qrTable',
    color: SERIES[2],
    core: true
  },
  {
    key: 'Pos',
    labelKey: 'RESTAURANTS_REVENUE.channel.pos',
    color: OTHER,
    core: true
  }
]

export const ORDER_TYPE_SPECS: readonly SplitSpec[] = [
  {
    key: 'Delivery',
    labelKey: 'RESTAURANTS_REVENUE.orderType.delivery',
    color: SERIES[0],
    core: true
  },
  {
    key: 'Pickup',
    labelKey: 'RESTAURANTS_REVENUE.orderType.pickup',
    color: SERIES[1],
    core: true
  },
  {
    key: 'DineIn',
    labelKey: 'RESTAURANTS_REVENUE.orderType.dineIn',
    color: SERIES[2],
    core: true
  },
  {
    key: 'Takeaway',
    labelKey: 'RESTAURANTS_REVENUE.orderType.takeaway',
    color: OTHER,
    core: false
  },
  {
    key: 'Other',
    labelKey: 'RESTAURANTS_REVENUE.orderType.other',
    color: OTHER,
    core: false
  }
]

// Overview

export function mapOverview(
  api: OverviewResult,
  query: DashboardQuery
): OverviewView {
  const range = periodRange(api?.period, query)
  const hourly = (api?.series?.granularity ?? '') === 'hour' || isHourly(range)
  const kpis = api?.kpis
  const average = api?.platformAverage
  const channels = mapSplits(api?.channels, CHANNEL_SPECS)
  const orderTypes = mapSplits(api?.orderTypes, ORDER_TYPE_SPECS).sort(
    (a, b) => b.value - a.value
  )
  return {
    currency: api?.currency || 'EGP',
    comparedUntil:
      typeof api?.period?.comparedUntil === 'string'
        ? api.period.comparedUntil
        : null,
    granularity: hourly ? 'hour' : 'day',
    orders: {
      current: num(kpis?.orders?.current),
      previous: num(kpis?.orders?.previous)
    },
    revenue: {
      current: num(kpis?.revenue?.current),
      previous: num(kpis?.revenue?.previous),
      changePercent: numOrNull(kpis?.revenue?.changePercent)
    },
    averageOrder: {
      current: num(kpis?.averageOrder?.current),
      previous: num(kpis?.averageOrder?.previous),
      changePercent: numOrNull(kpis?.averageOrder?.changePercent)
    },
    ordersChangePercent: numOrNull(kpis?.orders?.changePercent),
    series: mapSeries(api, range, hourly, api?.period?.comparedUntil ?? null),
    channels,
    channelOrders: channels.reduce((sum, row) => sum + row.value, 0),
    orderTypes,
    payments: mapPayments(api),
    average: {
      restaurantCount: num(average?.restaurantCount),
      revenue: num(average?.kpis?.revenue?.current),
      orders: num(average?.kpis?.orders?.current),
      averageOrder: num(average?.kpis?.averageOrder?.current),
      figures: {
        revenue: figure(average?.kpis?.revenue),
        orders: figure(average?.kpis?.orders),
        averageOrder: figure(average?.kpis?.averageOrder)
      }
    },
    linesTruncated: api?.series?.byRestaurantTruncated === true,
    totalSelected: num(api?.series?.totalSelected)
  }
}

function figure(kpi: ApiKpi | null | undefined): AverageFigure {
  return {
    current: num(kpi?.current),
    previous: num(kpi?.previous),
    changePercent: numOrNull(kpi?.changePercent)
  }
}

function mapSplits(
  splits: ApiSplit[] | null | undefined,
  specs: readonly SplitSpec[]
): ShareRow[] {
  const byKey = new Map<string, ApiSplit>()
  for (const split of splits ?? []) {
    if (split && typeof split.key === 'string') {
      byKey.set(split.key.toLowerCase(), split)
    }
  }
  const rows = specs
    .map((spec) => {
      const split = byKey.get(spec.key.toLowerCase())
      return { spec, value: num(split?.orders), orders: num(split?.orders) }
    })
    .filter((row) => row.spec.core || row.value > 0)
  const shares = roundShares(rows.map((row) => row.value))
  return rows.map((row, i) => ({
    key: row.spec.key,
    labelKey: row.spec.labelKey,
    value: row.value,
    orders: row.orders,
    share: shares[i],
    color: row.spec.color
  }))
}

/**
 * Zero-filled, index-aligned series for both periods and the average line: a
 * bucket the server left out (no orders) is a 0, not a gap the line skips.
 */
export function mapSeries(
  api: Pick<OverviewResult, 'series' | 'platformAverage'> | null | undefined,
  range: DateRange,
  hourly: boolean,
  comparedUntil: string | null = null
): RevenueSeries {
  const previous = previousRange(range)
  const buckets = bucketsOf(range, hourly)
  const previousBuckets = bucketsOf(
    hourly ? { from: previous.to, to: previous.to } : previous,
    hourly
  )
  const current = indexPoints(api?.series?.current, hourly)
  const prior = indexPoints(api?.series?.previous, hourly)
  const mean = indexPoints(api?.platformAverage?.series?.current, hourly)
  const meanPrior = indexPoints(api?.platformAverage?.series?.previous, hourly)
  // Today vs yesterday "until this time": the previous line stops at the
  // cut-off hour (missing buckets after it are nulls, not zeros).
  const cutoffHour = hourly ? hourOf(comparedUntil) : null
  const previousValue = (
    bucket: string,
    field: 'revenue' | 'orders',
    from: Map<string, BucketFigures> = prior
  ) => {
    const point = from.get(bucket)
    if (point && point[field] === null) return null
    if (point) return point[field]
    if (cutoffHour !== null && Number(bucket.slice(11, 13)) >= cutoffHour) {
      return null
    }
    return 0
  }
  const lines = (api?.series?.byRestaurant ?? [])
    .filter((r) => r && typeof r.restaurantId === 'string')
    .map((r) => {
      const points = indexPoints(r.current, hourly)
      return {
        id: r.restaurantId,
        nameEn: r.name || r.nameAr || '',
        nameAr: r.nameAr || r.name || '',
        revenue: buckets.map((b) => points.get(b)?.revenue ?? 0),
        orders: buckets.map((b) => points.get(b)?.orders ?? 0)
      }
    })
  return {
    granularity: hourly ? 'hour' : 'day',
    buckets,
    previousBuckets,
    revenue: buckets.map((b) => current.get(b)?.revenue ?? 0),
    orders: buckets.map((b) => current.get(b)?.orders ?? 0),
    previousRevenue: previousBuckets.map((b) => previousValue(b, 'revenue')),
    previousOrders: previousBuckets.map((b) => previousValue(b, 'orders')),
    averageRevenue: buckets.map((b) => mean.get(b)?.revenue ?? 0),
    averageOrders: buckets.map((b) => mean.get(b)?.orders ?? 0),
    averagePreviousRevenue: previousBuckets.map((b) =>
      previousValue(b, 'revenue', meanPrior)
    ),
    averagePreviousOrders: previousBuckets.map((b) =>
      previousValue(b, 'orders', meanPrior)
    ),
    restaurantLines: lines
  }
}

function bucketsOf(range: DateRange, hourly: boolean): string[] {
  if (!hourly) return daysOf(range)
  return Array.from(
    { length: 24 },
    (_, h) => `${range.from}T${String(h).padStart(2, '0')}:00`
  )
}

interface BucketFigures {
  revenue: number | null
  orders: number | null
}

function indexPoints(
  points: ApiSeriesPoint[] | null | undefined,
  hourly: boolean
): Map<string, BucketFigures> {
  const map = new Map<string, BucketFigures>()
  for (const point of points ?? []) {
    if (!point || typeof point.bucket !== 'string') continue
    const key = hourly
      ? `${point.bucket.slice(0, 13)}:00`
      : point.bucket.slice(0, 10)
    const prev = map.get(key)
    map.set(key, {
      revenue: addNullable(prev?.revenue, point.revenue),
      orders: addNullable(prev?.orders, point.orders)
    })
  }
  return map
}

/** Sum of two figures where null means "not compared" (stays null alone). */
function addNullable(a: number | null | undefined, b: unknown): number | null {
  const bn = isFiniteNumber(b) ? b : null
  if (a === undefined) return b === null ? null : (bn ?? 0)
  if (a === null && bn === null) return null
  return (a ?? 0) + (bn ?? 0)
}

/** Cairo hour of an ISO time with offset ("2026-11-17T13:25:00+02:00" is 13). */
export function hourOf(iso: string | null | undefined): number | null {
  const match = typeof iso === 'string' ? /T(\d{2}):/.exec(iso) : null
  return match ? Number(match[1]) : null
}

function mapPayments(api: OverviewResult): OverviewView['payments'] {
  const p = api?.payments
  const parts = [
    {
      key: 'Online',
      labelKey: 'RESTAURANTS_REVENUE.payments.online',
      color: SERIES[0],
      amount: num(p?.online?.amount),
      orders: num(p?.online?.orders),
      core: true
    },
    {
      key: 'Cash',
      labelKey: 'RESTAURANTS_REVENUE.payments.cash',
      color: SERIES[1],
      amount: num(p?.cash?.amount),
      orders: num(p?.cash?.orders),
      core: true
    },
    {
      key: 'Other',
      labelKey: 'RESTAURANTS_REVENUE.payments.other',
      color: OTHER,
      amount: num(p?.other?.amount),
      orders: num(p?.other?.orders),
      core: false
    }
  ].filter((part) => part.core || part.amount > 0)
  const shares = roundShares(parts.map((part) => part.amount))
  return {
    rows: parts.map((part, i) => ({
      key: part.key,
      labelKey: part.labelKey,
      value: part.amount,
      orders: part.orders,
      share: shares[i],
      color: part.color
    })),
    total: parts.reduce((sum, part) => sum + part.amount, 0),
    refundedOrders: num(p?.refunded?.orders),
    refundedAmount: num(p?.refunded?.amount)
  }
}

// Operations

export function mapOperations(api: OperationsResult): HandlingView {
  const accepted = num(api?.accepted)
  const rejected = num(api?.rejected)
  const decided = num(api?.decided) || accepted + rejected
  return {
    decided,
    accepted,
    rejected,
    acceptedPercent: decided
      ? (numOrNull(api?.acceptedPercent) ?? shareOf(accepted, decided))
      : null,
    rejectedPercent: decided
      ? (numOrNull(api?.rejectedPercent) ?? shareOf(rejected, decided))
      : null,
    topReasons: (api?.topRejectionReasons ?? [])
      .filter((r) => r && typeof r.reason === 'string' && r.reason.trim())
      .slice(0, 3)
      .map((r) => r.reason.trim()),
    medianAcceptSeconds: numOrNull(api?.medianAcceptSeconds),
    medianCompleteSeconds: numOrNull(api?.medianCompleteSeconds),
    live: {
      pendingNow: num(api?.live?.pendingNow),
      awaitingCompletion: num(api?.live?.awaitingCompletion),
      refundIssues: num(api?.live?.refundIssues)
    }
  }
}

// Heatmap

/** Rows top to bottom, Monday first. */
export const HEATMAP_WEEKDAYS = [1, 2, 3, 4, 5, 6, 0] as const

/** Column order: a business day runs from 06:00 to 05:00. */
const DAY_START_HOUR = 6
/**
 * The designed window, 10:00 to 02:00. Each row is one calendar weekday, so
 * the after-midnight columns are that same weekday's early hours. The window
 * widens only to show orders outside it.
 */
const WINDOW_FIRST = 10
const WINDOW_LAST = 2

export function mapHeatmap(api: HeatmapResult): HeatmapView {
  const grid = new Map<number, number[]>()
  for (const day of api?.days ?? []) {
    if (!day || !isFiniteNumber(day.weekday)) continue
    const hours = Array.from({ length: 24 }, (_, h) => num(day.hours?.[h]))
    grid.set(day.weekday, hours)
  }
  const countAt = (weekday: number, hour: number) =>
    grid.get(weekday)?.[hour] ?? 0

  const ordered = Array.from(
    { length: 24 },
    (_, i) => (DAY_START_HOUR + i) % 24
  )
  const busy = ordered.map((hour) =>
    HEATMAP_WEEKDAYS.some((weekday) => countAt(weekday, hour) > 0)
  )
  const firstBusy = busy.indexOf(true)
  const lastBusy = busy.lastIndexOf(true)
  let start = ordered.indexOf(WINDOW_FIRST)
  let end = ordered.indexOf(WINDOW_LAST)
  if (firstBusy !== -1) {
    start = Math.min(start, firstBusy)
    end = Math.max(end, lastBusy)
  }
  const hours = ordered.slice(start, end + 1)

  let max = 0
  let total = 0
  let peak: HeatmapView['peak'] = null
  for (const weekday of HEATMAP_WEEKDAYS) {
    for (let hour = 0; hour < 24; hour++) {
      const count = countAt(weekday, hour)
      total += count
      if (count > max) {
        max = count
        peak = { weekday, hour, count }
      }
    }
  }

  return {
    hours,
    rows: HEATMAP_WEEKDAYS.map((weekday) => ({
      weekday,
      cells: hours.map((hour) => {
        const count = countAt(weekday, hour)
        return { hour, count, level: heatLevel(count, max) }
      })
    })),
    max,
    total: num(api?.totalOrders) || total,
    peak
  }
}

// Top items

export function mapTopItems(api: TopItemsResult): TopItemRow[] {
  return (api?.items ?? [])
    .filter((item) => item && typeof item.itemId === 'string')
    .map((item) => ({
      id: item.itemId,
      name: item.name || item.nameAr || '',
      nameAr: item.nameAr || item.name || '',
      imageUrl: item.imageUrl || null,
      orders: num(item.orders),
      revenue: num(item.revenue),
      delta: percentDelta(num(item.orders), num(item.previousOrders), {
        serverPercent: numOrNull(item.ordersChangePercent)
      })
    }))
}

// Restaurants ranking

/** Rows by revenue, highest first, each with its bar length. */
export function mapRanking(api: RestaurantsRankingResult): RestaurantRow[] {
  const rows = (api?.restaurants ?? []).filter(
    (r) => r && typeof r.restaurantId === 'string'
  )
  const top = rows.reduce((m, r) => Math.max(m, num(r.revenue)), 0)
  return rows
    .map((r) => ({
      id: r.restaurantId,
      nameAr: r.nameAr ?? null,
      nameEn: r.nameEn ?? null,
      revenue: num(r.revenue),
      orders: num(r.orders),
      averageOrder: num(r.averageOrder),
      medianAcceptSeconds: numOrNull(r.medianAcceptSeconds),
      delta: percentDelta(num(r.revenue), num(r.previousRevenue), {
        serverPercent: numOrNull(r.revenueChangePercent)
      }),
      barShare: shareOf(num(r.revenue), top)
    }))
    .sort((a, b) => b.revenue - a.revenue)
}

// Helpers

function periodRange(
  period: ApiPeriod | null | undefined,
  query: DashboardQuery
): DateRange {
  return {
    from:
      typeof period?.from === 'string' ? period.from.slice(0, 10) : query.from,
    to: typeof period?.to === 'string' ? period.to.slice(0, 10) : query.to
  }
}

function num(value: unknown): number {
  return isFiniteNumber(value) ? value : 0
}

function numOrNull(value: unknown): number | null {
  return isFiniteNumber(value) ? value : null
}
