import {
  DEFAULT_PRESET,
  MAX_RANGE_DAYS,
  RANGE_ERROR_CODES,
  defaultPeriod,
  isSamePeriod,
  periodFor,
  rangeForPreset,
  resolvePeriod,
  validateCustomRange
} from './period'

// 2026-03-15 10:00 Cairo (UTC+2 in March before DST)
const NOW = new Date('2026-03-15T08:00:00Z')
const TODAY = '2026-03-15'

describe('period model', () => {
  it('defaults to the last 30 days', () => {
    expect(DEFAULT_PRESET).toBe('30d')
    expect(defaultPeriod(NOW)).toEqual({
      preset: '30d',
      range: { from: '2026-02-14', to: TODAY }
    })
  })

  describe('presets from Cairo today', () => {
    it('today is today only', () => {
      expect(rangeForPreset('today', null, NOW)).toEqual({
        from: TODAY,
        to: TODAY
      })
    })
    it('last 7 days is [today - 6, today]', () => {
      expect(rangeForPreset('7d', null, NOW)).toEqual({
        from: '2026-03-09',
        to: TODAY
      })
    })
    it('last 30 days is [today - 29, today]', () => {
      expect(rangeForPreset('30d', null, NOW)).toEqual({
        from: '2026-02-14',
        to: TODAY
      })
    })
    it('this month is [1st, today]', () => {
      expect(rangeForPreset('month', null, NOW)).toEqual({
        from: '2026-03-01',
        to: TODAY
      })
    })
    it('uses the Cairo day, not the viewer clock or UTC', () => {
      // 22:30 UTC is already the next day in Cairo
      const late = new Date('2026-03-15T22:30:00Z')
      expect(rangeForPreset('today', null, late).to).toBe('2026-03-16')
    })
    it('re-reads today on every call (no stale day across midnight)', () => {
      const before = new Date('2026-03-15T21:59:00Z')
      const after = new Date('2026-03-15T22:01:00Z')
      expect(rangeForPreset('7d', null, before).to).toBe('2026-03-15')
      expect(rangeForPreset('7d', null, after).to).toBe('2026-03-16')
    })
    it('resolvePeriod refreshes a preset period and keeps a custom one', () => {
      const stale = periodFor('7d', null, NOW)
      const next = new Date('2026-03-17T08:00:00Z')
      expect(resolvePeriod(stale, next).range.to).toBe('2026-03-17')
      const custom = periodFor('custom', { from: '2026-03-01', to: TODAY }, NOW)
      expect(resolvePeriod(custom, next)).toBe(custom)
    })
  })

  describe('validateCustomRange', () => {
    it('accepts a valid range and a single day', () => {
      expect(validateCustomRange('2026-03-01', '2026-03-10', TODAY)).toBeNull()
      expect(validateCustomRange(TODAY, TODAY, TODAY)).toBeNull()
    })
    it('accepts 366 days and rejects 367', () => {
      expect(MAX_RANGE_DAYS).toBe(366)
      // 2025-03-15 .. 2026-03-15 is 366 days inclusive
      expect(validateCustomRange('2025-03-15', TODAY, TODAY)).toBeNull()
      expect(validateCustomRange('2025-03-14', TODAY, TODAY)).toBe('tooLong')
    })
    it('rejects an end before the start', () => {
      expect(validateCustomRange('2026-03-10', '2026-03-01', TODAY)).toBe(
        'order'
      )
    })
    it('rejects a future end', () => {
      expect(validateCustomRange('2026-03-10', '2026-03-16', TODAY)).toBe(
        'future'
      )
    })
    it('rejects missing or malformed days', () => {
      expect(validateCustomRange(null, TODAY, TODAY)).toBe('invalid')
      expect(validateCustomRange(TODAY, undefined, TODAY)).toBe('invalid')
      expect(validateCustomRange('2026-02-30', TODAY, TODAY)).toBe('invalid')
      expect(validateCustomRange('15/03/2026', TODAY, TODAY)).toBe('invalid')
    })
    it('maps to the SuperAdmin.Range codes', () => {
      expect(RANGE_ERROR_CODES).toEqual({
        invalid: 'SuperAdmin.Range.Invalid',
        order: 'SuperAdmin.Range.Invalid',
        future: 'SuperAdmin.Range.FutureDate',
        tooLong: 'SuperAdmin.Range.TooLong'
      })
    })
  })

  describe('custom periods', () => {
    it('keeps a valid custom range', () => {
      const p = periodFor(
        'custom',
        { from: '2026-03-01', to: '2026-03-10' },
        NOW
      )
      expect(p).toEqual({
        preset: 'custom',
        range: { from: '2026-03-01', to: '2026-03-10' }
      })
    })
    it('falls back to 30d on invalid custom input', () => {
      const p = periodFor(
        'custom',
        { from: '2026-03-10', to: '2026-03-01' },
        NOW
      )
      expect(p.preset).toBe('30d')
      expect(p.range).toEqual({ from: '2026-02-14', to: TODAY })
      expect(rangeForPreset('custom', null, NOW)).toEqual(p.range)
    })
    it('an invalid custom range never replaces the applied period', () => {
      const applied = periodFor('7d', null, NOW)
      const candidate = validateCustomRange('2026-03-10', '2026-03-01', TODAY)
      const next = candidate ? applied : periodFor('custom', {}, NOW)
      expect(next).toBe(applied)
    })
  })

  it('compares periods', () => {
    expect(
      isSamePeriod(periodFor('7d', null, NOW), periodFor('7d', null, NOW))
    ).toBe(true)
    expect(
      isSamePeriod(periodFor('7d', null, NOW), periodFor('30d', null, NOW))
    ).toBe(false)
  })
})
