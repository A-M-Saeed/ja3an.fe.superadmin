import {
  durationParts,
  heatLevel,
  percentDelta,
  pointsDelta,
  roundShares,
  shareOf
} from './restaurants-revenue.definitions'
import {
  formatDuration,
  hourLabel,
  longDate,
  shortDate,
  timeOfDay,
  weekdayShort
} from './restaurants-revenue.labels'

describe('percentDelta', () => {
  it('follows the sign of current - previous', () => {
    expect(percentDelta(112.4, 100)).toEqual({
      direction: 'up',
      value: 12.4,
      unit: 'percent',
      tone: 'good'
    })
    expect(percentDelta(97, 100)).toEqual({
      direction: 'down',
      value: 3,
      unit: 'percent',
      tone: 'bad'
    })
  })

  it('has no baseline for a previous value of 0', () => {
    expect(percentDelta(5, 0).direction).toBe('new')
    expect(percentDelta(0, 0).direction).toBe('none')
  })

  it('uses the server size but recomputes the sign', () => {
    const d = percentDelta(90, 100, { serverPercent: -10.04 })
    expect(d.direction).toBe('down')
    expect(d.value).toBe(10)
  })

  it('flips the tone when lower is better', () => {
    expect(percentDelta(90, 100, { higherIsBetter: false }).tone).toBe('good')
  })

  it('is flat for equal values and none for non-finite input', () => {
    expect(percentDelta(100, 100).direction).toBe('flat')
    expect(percentDelta(NaN, 1).direction).toBe('none')
  })
})

describe('pointsDelta', () => {
  it('compares rates in points', () => {
    expect(pointsDelta(5.5, 4.2)).toMatchObject({
      direction: 'up',
      value: 1.3,
      unit: 'points'
    })
  })

  it('is new without a previous rate and none without a current one', () => {
    expect(pointsDelta(5, null).direction).toBe('new')
    expect(pointsDelta(null, null).direction).toBe('none')
  })
})

describe('shares', () => {
  it('shareOf is 0 for a zero total', () => {
    expect(shareOf(1, 0)).toBe(0)
    expect(shareOf(25, 100)).toBe(25)
  })

  it('roundShares always adds up to 100', () => {
    for (const values of [
      [1, 1, 1],
      [33, 33, 34],
      [7, 5, 3, 1]
    ]) {
      expect(roundShares(values).reduce((a, b) => a + b, 0)).toBe(100)
    }
    expect(roundShares([0, 0])).toEqual([0, 0])
    expect(roundShares([1, 1, 1])).toEqual([34, 33, 33])
  })
})

describe('heatLevel', () => {
  it('gives the busiest hour the darkest step and the rest at least the lightest', () => {
    expect(heatLevel(10, 10)).toBe(6)
    expect(heatLevel(0, 10)).toBe(1)
    expect(heatLevel(1, 10)).toBe(1)
    expect(heatLevel(2, 10)).toBe(2)
    expect(heatLevel(3, 10)).toBe(3)
    expect(heatLevel(5, 10)).toBe(4)
    expect(heatLevel(7, 10)).toBe(5)
    expect(heatLevel(9, 10)).toBe(6)
    expect(heatLevel(5, 0)).toBe(1)
  })
})

describe('durations', () => {
  const units = { h: 'h', m: 'm', s: 's' }

  it('keeps seconds under 10 minutes and drops them above', () => {
    expect(durationParts(160)).toEqual({ hours: 0, minutes: 2, seconds: 40 })
    expect(durationParts(1100)).toEqual({ hours: 0, minutes: 18, seconds: 0 })
    expect(durationParts(3900)).toEqual({ hours: 1, minutes: 5, seconds: 0 })
  })

  it('formats 2m 40s, 18m, 1h 05m and 45s', () => {
    expect(formatDuration(160, units)).toBe('2m 40s')
    expect(formatDuration(1100, units)).toBe('18m')
    expect(formatDuration(3900, units)).toBe('1h 05m')
    expect(formatDuration(45, units)).toBe('45s')
  })
})

describe('labels', () => {
  it('writes dates with Latin digits in both languages', () => {
    expect(shortDate('2026-10-19', 'en')).toBe('19 Oct')
    expect(shortDate('2026-10-19', 'ar')).toMatch(/^19 /)
    expect(longDate('2026-11-13', 'en')).toContain('13')
    expect(longDate('2026-11-13', 'ar')).toMatch(/13/)
  })

  it('writes hours and times as Cairo local, without conversion', () => {
    expect(hourLabel(21, 'en')).toMatch(/^9\s?PM$/)
    expect(hourLabel(21, 'ar')).toMatch(/^9/)
    expect(timeOfDay('2026-11-17T13:25:00+02:00', 'en')).toMatch(/^1:25\s?PM$/)
    expect(timeOfDay('nope', 'en')).toBe('')
  })

  it('names weekdays from Sunday = 0', () => {
    expect(weekdayShort(0, 'en')).toBe('Sun')
    expect(weekdayShort(1, 'en')).toBe('Mon')
    expect(weekdayShort(6, 'en')).toBe('Sat')
  })
})
