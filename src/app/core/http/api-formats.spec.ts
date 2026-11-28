import {
  enumOrRaw,
  formatCairoDate,
  isEnum,
  parseHourLabel,
  parseInstant,
  parseTime
} from './api-formats'

describe('parseInstant', () => {
  it('parses +00:00, +02:00 and Z to the same moment', () => {
    const a = parseInstant('2026-11-28T10:15:00+00:00')
    const b = parseInstant('2026-11-28T12:15:00+02:00')
    const c = parseInstant('2026-11-28T10:15:00Z')
    expect(a?.getTime()).toBe(b?.getTime())
    expect(a?.getTime()).toBe(c?.getTime())
  })

  it('never assumes Z for a string without an offset', () => {
    expect(parseInstant('2026-11-28T10:15:00')).toBeNull()
    expect(parseInstant('not a date')).toBeNull()
    expect(parseInstant(null)).toBeNull()
  })
})

describe('formatCairoDate', () => {
  it('uses the Cairo day across midnight (winter, +02:00)', () => {
    expect(formatCairoDate('2026-11-28T21:59:59+00:00')).toBe('2026-11-28')
    expect(formatCairoDate('2026-11-28T22:00:00+00:00')).toBe('2026-11-29')
  })

  it('returns an empty string for an invalid input', () => {
    expect(formatCairoDate('2026-11-28T10:00:00')).toBe('')
  })
})

describe('time parsing', () => {
  it('parses HH:mm', () => {
    expect(parseTime('22:30')).toEqual({ hours: 22, minutes: 30 })
    expect(parseHourLabel('00:00')).toEqual({ hours: 0, minutes: 0 })
    expect(parseTime('24:00')).toBeNull()
    expect(parseTime('9:5')).toBeNull()
    expect(parseTime(null)).toBeNull()
  })
})

describe('enums', () => {
  const values = ['Pos', 'Kds'] as const

  it('guards known values', () => {
    expect(isEnum(values, 'Pos')).toBe(true)
    expect(isEnum(values, 'Other')).toBe(false)
  })

  it('falls back to the raw value for an unknown one', () => {
    expect(enumOrRaw(values, 'Kds')).toEqual({ known: true, value: 'Kds' })
    expect(enumOrRaw(values, 'Tablet')).toEqual({ known: false, raw: 'Tablet' })
    expect(enumOrRaw(values, null)).toEqual({ known: false, raw: '' })
  })
})
