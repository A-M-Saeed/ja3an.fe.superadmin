import {
  daysOf,
  isHourly,
  previousRange,
  rangeLength
} from './restaurants-revenue.period'

describe('dashboard period maths', () => {
  it('counts both ends of a range', () => {
    expect(rangeLength({ from: '2026-11-01', to: '2026-11-01' })).toBe(1)
    expect(rangeLength({ from: '2026-11-01', to: '2026-11-30' })).toBe(30)
  })

  it('previous range is the same length ending the day before from', () => {
    expect(previousRange({ from: '2026-11-01', to: '2026-11-30' })).toEqual({
      from: '2026-10-02',
      to: '2026-10-31'
    })
    expect(previousRange({ from: '2026-11-17', to: '2026-11-17' })).toEqual({
      from: '2026-11-16',
      to: '2026-11-16'
    })
    expect(previousRange({ from: '2026-03-01', to: '2026-03-07' })).toEqual({
      from: '2026-02-22',
      to: '2026-02-28'
    })
  })

  it('previous range crosses a leap day and a year boundary', () => {
    expect(previousRange({ from: '2028-03-01', to: '2028-03-03' })).toEqual({
      from: '2028-02-27',
      to: '2028-02-29'
    })
    expect(previousRange({ from: '2026-01-01', to: '2026-01-05' })).toEqual({
      from: '2025-12-27',
      to: '2025-12-31'
    })
  })

  it('lists every day in order', () => {
    expect(daysOf({ from: '2026-02-27', to: '2026-03-02' })).toEqual([
      '2026-02-27',
      '2026-02-28',
      '2026-03-01',
      '2026-03-02'
    ])
  })

  it('is hourly only for a single day', () => {
    expect(isHourly({ from: '2026-11-01', to: '2026-11-01' })).toBe(true)
    expect(isHourly({ from: '2026-11-01', to: '2026-11-02' })).toBe(false)
  })
})
