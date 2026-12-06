import { SignUpSeries } from './users-api.types'
import { isSignUpsEmpty, toSignUpsChart } from './users.mappers'

const series = (
  granularity: SignUpSeries['granularity'],
  points: [string, number][]
): SignUpSeries => ({
  granularity,
  points: points.map(([date, count]) => ({ date, count }))
})

const en = { lang: 'en', series: 'Sign-ups' }

describe('users mappers', () => {
  it('builds one count series over the server dates and granularity', () => {
    const { data, isEmpty } = toSignUpsChart(
      series('day', [
        ['2026-11-27', 3],
        ['2026-11-28', 0]
      ]),
      en
    )
    expect(data.granularity).toBe('day')
    expect(data.points).toEqual(['2026-11-27', '2026-11-28'])
    expect(data.series).toEqual([{ label: 'Sign-ups', data: [3, 0] }])
    expect(isEmpty).toBe(false)
  })

  it('labels day buckets with the month name in English', () => {
    const { labels } = toSignUpsChart(series('day', [['2026-11-07', 1]]), en)
    expect(labels).toEqual(['7 Nov'])
  })

  it('labels week buckets like days and month buckets with the year', () => {
    const week = toSignUpsChart(series('week', [['2026-11-14', 1]]), en)
    expect(week.labels).toEqual(['14 Nov'])
    const month = toSignUpsChart(series('month', [['2026-11-01', 1]]), en)
    expect(month.labels).toEqual(['Nov 2026'])
  })

  it('uses Arabic month names with Latin digits', () => {
    const { labels } = toSignUpsChart(series('day', [['2026-11-07', 1]]), {
      lang: 'ar',
      series: 'x'
    })
    expect(labels[0]).toMatch(/^7 /)
    expect(labels[0]).toMatch(/[؀-ۿ]/)
    expect(labels[0]).not.toMatch(/[٠-٩]/)
  })

  it('flags isEmpty for no points', () => {
    expect(toSignUpsChart(series('day', []), en).isEmpty).toBe(true)
  })

  it('flags isEmpty when every count is 0 and not otherwise', () => {
    expect(
      isSignUpsEmpty(
        series('week', [
          ['2026-11-07', 0],
          ['2026-11-14', 0]
        ])
      )
    ).toBe(true)
    expect(isSignUpsEmpty(series('week', [['2026-11-07', 1]]))).toBe(false)
  })
})
