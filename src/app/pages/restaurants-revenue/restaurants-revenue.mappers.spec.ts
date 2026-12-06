import {
  HeatmapResult,
  OperationsResult,
  OverviewResult
} from './restaurants-revenue-api.types'
import {
  fillCount,
  hourOf,
  mapHeatmap,
  mapOperations,
  mapOverview,
  mapRanking,
  mapSeries,
  mapTopItems,
  restaurantCountForm
} from './restaurants-revenue.mappers'

const kpi = (current: number, previous: number) => ({
  current,
  previous,
  changePercent: previous ? ((current - previous) / previous) * 100 : null
})

const overviewOf = (over: Partial<OverviewResult> = {}): OverviewResult => ({
  period: {
    from: '2026-11-01',
    to: '2026-11-03',
    previousFrom: '2026-10-29',
    previousTo: '2026-10-31',
    granularity: 'day',
    timeZone: 'Africa/Cairo',
    comparedUntil: null
  },
  currency: 'EGP',
  restaurantCount: 3,
  kpis: {
    revenue: kpi(300, 200),
    orders: kpi(6, 4),
    averageOrder: kpi(50, 50)
  },
  series: {
    granularity: 'day',
    current: [
      { bucket: '2026-11-01', orders: 4, revenue: 200 },
      { bucket: '2026-11-03', orders: 2, revenue: 100 }
    ],
    previous: [{ bucket: '2026-10-30', orders: 4, revenue: 200 }]
  },
  channels: [
    { key: 'Website', orders: 3, revenue: 150, share: 50 },
    { key: 'APP', orders: 2, revenue: 100, share: 33.3 },
    { key: 'QrTable', orders: 1, revenue: 50, share: 16.7 }
  ],
  orderTypes: [
    { key: 'Pickup', orders: 1, revenue: 50, share: 16.7 },
    { key: 'Delivery', orders: 5, revenue: 250, share: 83.3 }
  ],
  payments: {
    cash: { orders: 2, amount: 100 },
    online: { orders: 4, amount: 200 },
    refunded: { orders: 1, amount: 20 }
  },
  platformAverage: {
    restaurantCount: 3,
    kpis: {
      revenue: kpi(100, 66.67),
      orders: kpi(2, 1.3),
      averageOrder: kpi(50, 50)
    },
    series: {
      current: [{ bucket: '2026-11-02', orders: 2, revenue: 100 }],
      previous: []
    }
  },
  ...over
})

const query = {
  from: '2026-11-01',
  to: '2026-11-03',
  currency: 'EGP',
  restaurantIds: [],
  branchIds: []
}

describe('mapOverview', () => {
  it('zero-fills the series of both periods and the average, index-aligned', () => {
    const view = mapOverview(overviewOf(), query)
    expect(view.series.buckets).toEqual([
      '2026-11-01',
      '2026-11-02',
      '2026-11-03'
    ])
    expect(view.series.revenue).toEqual([200, 0, 100])
    expect(view.series.orders).toEqual([4, 0, 2])
    expect(view.series.previousBuckets).toEqual([
      '2026-10-29',
      '2026-10-30',
      '2026-10-31'
    ])
    expect(view.series.previousRevenue).toEqual([0, 200, 0])
    expect(view.series.averageRevenue).toEqual([0, 100, 0])
    expect(view.series.averageOrders).toEqual([0, 2, 0])
  })

  it('reads the kpis, the average and the currency', () => {
    const view = mapOverview(overviewOf(), query)
    expect(view.currency).toBe('EGP')
    expect(view.revenue).toMatchObject({ current: 300, previous: 200 })
    expect(view.orders).toEqual({ current: 6, previous: 4 })
    expect(view.average).toMatchObject({
      restaurantCount: 3,
      revenue: 100,
      orders: 2,
      averageOrder: 50
    })
    expect(view.average.figures.revenue).toMatchObject({
      current: 100,
      previous: 66.67
    })
    expect(view.linesTruncated).toBe(false)
    expect(view.totalSelected).toBe(0)
  })

  it('reads the previous average series and zero-fills it', () => {
    const view = mapOverview(
      overviewOf({
        platformAverage: {
          restaurantCount: 3,
          kpis: overviewOf().platformAverage.kpis,
          series: {
            current: [],
            previous: [{ bucket: '2026-10-30', orders: 1.5, revenue: 80 }]
          }
        }
      }),
      query
    )
    expect(view.series.averagePreviousRevenue).toEqual([0, 80, 0])
    expect(view.series.averagePreviousOrders).toEqual([0, 1.5, 0])
  })

  it('maps one zero-filled line per restaurant and the truncation note', () => {
    const base = overviewOf()
    const view = mapOverview(
      overviewOf({
        series: {
          ...base.series,
          byRestaurant: [
            {
              restaurantId: 'a',
              name: 'Alpha',
              nameAr: 'ألفا',
              current: [{ bucket: '2026-11-02', orders: 1, revenue: 40 }]
            },
            {
              restaurantId: 'b',
              name: 'Beta',
              nameAr: '',
              current: []
            }
          ],
          byRestaurantTruncated: true,
          totalSelected: 9
        }
      }),
      query
    )
    expect(view.series.restaurantLines).toHaveLength(2)
    expect(view.series.restaurantLines[0]).toMatchObject({
      id: 'a',
      nameEn: 'Alpha',
      nameAr: 'ألفا',
      revenue: [0, 40, 0]
    })
    expect(view.series.restaurantLines[1].nameAr).toBe('Beta')
    expect(view.linesTruncated).toBe(true)
    expect(view.totalSelected).toBe(9)
  })

  it('shares of channels and order types add up to 100, order types ranked', () => {
    const view = mapOverview(overviewOf(), query)
    const total = (rows: { share: number }[]) =>
      rows.reduce((s, r) => s + r.share, 0)
    expect(total(view.channels)).toBe(100)
    expect(view.channels.map((r) => r.key)).toEqual([
      'Website',
      'App',
      'QrTable',
      'Pos'
    ])
    expect(view.channels.find((r) => r.key === 'Pos')?.value).toBe(0)
    expect(view.orderTypes.map((r) => r.key)).toEqual([
      'Delivery',
      'Pickup',
      'DineIn'
    ])
    expect(view.channelOrders).toBe(6)
  })

  it('shows Other payments only when there are some, refunds apart', () => {
    const view = mapOverview(overviewOf(), query)
    expect(view.payments.rows.map((r) => r.key)).toEqual(['Online', 'Cash'])
    expect(view.payments.refundedAmount).toBe(20)
    expect(view.payments.refundedOrders).toBe(1)
    const withOther = mapOverview(
      overviewOf({
        payments: {
          cash: { orders: 0, amount: 0 },
          online: { orders: 0, amount: 0 },
          other: { orders: 1, amount: 10 },
          refunded: { orders: 0, amount: 0 }
        }
      }),
      query
    )
    expect(withOther.payments.rows.map((r) => r.key)).toContain('Other')
  })

  it('survives a missing body without throwing', () => {
    const view = mapOverview({} as OverviewResult, query)
    expect(view.revenue.current).toBe(0)
    expect(view.series.buckets).toHaveLength(3)
    expect(view.average.restaurantCount).toBe(0)
  })
})

describe('mapSeries today vs yesterday', () => {
  const range = { from: '2026-11-17', to: '2026-11-17' }

  it('is hourly with 24 buckets and the previous line ends at the cut-off', () => {
    const series = mapSeries(
      {
        series: {
          granularity: 'hour',
          current: [{ bucket: '2026-11-17T09:00', orders: 1, revenue: 10 }],
          previous: [{ bucket: '2026-11-16T09:00', orders: 2, revenue: 20 }]
        },
        platformAverage: {
          restaurantCount: 0,
          kpis: {} as never,
          series: { current: [], previous: [] }
        }
      },
      range,
      true,
      '2026-11-17T13:25:00+02:00'
    )
    expect(series.buckets).toHaveLength(24)
    expect(series.buckets[9]).toBe('2026-11-17T09:00')
    expect(series.previousBuckets[9]).toBe('2026-11-16T09:00')
    expect(series.revenue[9]).toBe(10)
    expect(series.previousRevenue[9]).toBe(20)
    expect(series.previousRevenue[10]).toBe(0)
    expect(series.previousRevenue[13]).toBeNull()
    expect(series.previousRevenue[23]).toBeNull()
  })

  it('reads the cut-off hour of an ISO time', () => {
    expect(hourOf('2026-11-17T13:25:00+02:00')).toBe(13)
    expect(hourOf(null)).toBeNull()
  })
})

describe('mapOperations', () => {
  const api: OperationsResult = {
    decided: 20,
    accepted: 18,
    rejected: 2,
    acceptedPercent: 90,
    rejectedPercent: 10,
    topRejectionReasons: [
      { reason: ' Too busy ', count: 2 },
      { reason: '', count: 1 },
      { reason: 'A', count: 1 },
      { reason: 'B', count: 1 },
      { reason: 'C', count: 1 }
    ],
    medianAcceptSeconds: 160,
    medianCompleteSeconds: null,
    live: { pendingNow: 3, awaitingCompletion: 5, refundIssues: 1 }
  }

  it('maps the figures and keeps the top three non-blank reasons', () => {
    const view = mapOperations(api)
    expect(view.acceptedPercent).toBe(90)
    expect(view.topReasons).toEqual(['Too busy', 'A', 'B'])
    expect(view.medianAcceptSeconds).toBe(160)
    expect(view.medianCompleteSeconds).toBeNull()
    expect(view.live).toEqual({
      pendingNow: 3,
      awaitingCompletion: 5,
      refundIssues: 1
    })
  })

  it('has no percentages when nothing was decided', () => {
    const view = mapOperations({
      ...api,
      decided: 0,
      accepted: 0,
      rejected: 0,
      acceptedPercent: null,
      rejectedPercent: null
    })
    expect(view.acceptedPercent).toBeNull()
    expect(view.rejectedPercent).toBeNull()
  })
})

describe('mapHeatmap', () => {
  const grid = (cells: [number, number, number][]): HeatmapResult => {
    const days = Array.from({ length: 7 }, (_, weekday) => ({
      weekday,
      hours: new Array<number>(24).fill(0)
    }))
    for (const [weekday, hour, count] of cells)
      days[weekday].hours[hour] = count
    return { days, maxOrders: 0, totalOrders: 0 }
  }

  it('lists Monday first and defaults to 10:00 to 02:00', () => {
    const view = mapHeatmap(grid([[5, 20, 10]]))
    expect(view.rows.map((r) => r.weekday)).toEqual([1, 2, 3, 4, 5, 6, 0])
    expect(view.hours[0]).toBe(10)
    expect(view.hours[view.hours.length - 1]).toBe(2)
    expect(view.hours).toHaveLength(17)
  })

  it('finds the peak, the total and the ramp steps', () => {
    const view = mapHeatmap(
      grid([
        [5, 20, 10],
        [1, 12, 5],
        [2, 13, 1]
      ])
    )
    expect(view.peak).toEqual({ weekday: 5, hour: 20, count: 10 })
    expect(view.max).toBe(10)
    expect(view.total).toBe(16)
    const friday = view.rows.find((r) => r.weekday === 5)
    expect(friday?.cells.find((c) => c.hour === 20)?.level).toBe(6)
    expect(
      view.rows.find((r) => r.weekday === 3)?.cells.every((c) => c.level === 1)
    ).toBe(true)
  })

  it('widens only to show orders outside the window', () => {
    const view = mapHeatmap(grid([[1, 7, 1]]))
    expect(view.hours[0]).toBe(7)
    const late = mapHeatmap(grid([[1, 4, 1]]))
    expect(late.hours[late.hours.length - 1]).toBe(4)
  })

  it('has no peak without orders', () => {
    const view = mapHeatmap(grid([]))
    expect(view.peak).toBeNull()
    expect(view.max).toBe(0)
  })
})

describe('mapTopItems', () => {
  it('maps names, falling back between languages, and the order change', () => {
    const rows = mapTopItems({
      items: [
        {
          itemId: 'i1',
          name: '',
          nameAr: 'كشري',
          orders: 12,
          revenue: 540,
          previousOrders: 10,
          previousRevenue: 400,
          ordersChangePercent: 20
        }
      ]
    })
    expect(rows[0]).toMatchObject({
      id: 'i1',
      name: 'كشري',
      nameAr: 'كشري',
      imageUrl: null,
      orders: 12,
      revenue: 540
    })
    expect(rows[0].delta).toMatchObject({ direction: 'up', value: 20 })
  })
})

describe('mapRanking', () => {
  it('sorts by revenue and scales the bars to the top restaurant', () => {
    const rows = mapRanking({
      restaurants: [
        {
          restaurantId: 'b',
          nameEn: 'B',
          orders: 5,
          revenue: 250,
          averageOrder: 50,
          medianAcceptSeconds: 90,
          previousRevenue: 0,
          revenueChangePercent: null
        },
        {
          restaurantId: 'a',
          nameEn: 'A',
          orders: 10,
          revenue: 1000,
          averageOrder: 100,
          medianAcceptSeconds: null,
          previousRevenue: 800,
          revenueChangePercent: 25
        }
      ]
    })
    expect(rows.map((r) => r.id)).toEqual(['a', 'b'])
    expect(rows.map((r) => r.barShare)).toEqual([100, 25])
    expect(rows[0].delta.direction).toBe('up')
    expect(rows[1].delta.direction).toBe('new')
  })
})

describe('plural helpers', () => {
  it('picks the form used by the translations', () => {
    expect(restaurantCountForm('en', 1)).toBe('one')
    expect(restaurantCountForm('en', 0)).toBe('other')
    expect(restaurantCountForm('ar', 2)).toBe('two')
    expect(restaurantCountForm('ar', 5)).toBe('few')
    expect(restaurantCountForm('ar', 20)).toBe('other')
    expect(fillCount('{{count}} restaurants', 7)).toBe('7 restaurants')
  })
})
