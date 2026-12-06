import {
  addDays,
  cairoDateOf,
  cairoTimeOf,
  diffDays,
  todayInCairo
} from './cairo-time'

describe('cairo-time', () => {
  it('todayInCairo uses Cairo, not the runner zone (UTC)', () => {
    // 22:30 UTC on the 28th is already the 29th in Cairo (+02:00 in winter).
    expect(todayInCairo(new Date('2026-11-28T22:30:00Z'))).toBe('2026-11-29')
    expect(todayInCairo(new Date('2026-11-28T21:30:00Z'))).toBe('2026-11-28')
  })

  it('handles Cairo daylight time (+03:00 in summer)', () => {
    expect(cairoDateOf('2026-07-01T21:00:00+00:00')).toBe('2026-07-02')
    expect(cairoDateOf('2026-07-01T20:59:00+00:00')).toBe('2026-07-01')
  })

  it('cairoDateOf and cairoTimeOf agree across midnight', () => {
    expect(cairoDateOf('2026-11-28T23:59:00+02:00')).toBe('2026-11-28')
    expect(cairoTimeOf('2026-11-28T23:59:00+02:00')).toBe('23:59')
    expect(cairoDateOf('2026-11-28T22:00:00+00:00')).toBe('2026-11-29')
    expect(cairoTimeOf('2026-11-28T22:00:00+00:00')).toBe('00:00')
  })

  it('addDays crosses month and year ends', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29')
    expect(addDays('2026-11-28', -29)).toBe('2026-10-30')
  })

  it('diffDays is a - b in whole days', () => {
    expect(diffDays('2026-11-28', '2026-11-28')).toBe(0)
    expect(diffDays('2027-01-01', '2026-12-31')).toBe(1)
    expect(diffDays('2026-11-01', '2026-11-30')).toBe(-29)
  })
})
