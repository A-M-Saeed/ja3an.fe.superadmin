import type { PrimeNG } from 'primeng/config'
import { PRIME_LOCALES, applyPrimeLocale } from './primeng-locale'

const ARABIC_INDIC = /[٠-٩۰-۹]/
const ARABIC = /[؀-ۿ]/

function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap(strings)
  if (value && typeof value === 'object') {
    return Object.values(value).flatMap(strings)
  }
  return []
}

describe('PrimeNG locales', () => {
  it('Arabic has Arabic names and Saturday first', () => {
    const ar = PRIME_LOCALES.ar
    expect(ar.firstDayOfWeek).toBe(6)
    expect(ar.dayNames).toHaveLength(7)
    expect(ar.monthNames).toHaveLength(12)
    for (const s of [
      ...(ar.dayNames ?? []),
      ...(ar.dayNamesShort ?? []),
      ...(ar.dayNamesMin ?? []),
      ...(ar.monthNames ?? []),
      ...(ar.monthNamesShort ?? [])
    ]) {
      expect(ARABIC.test(s)).toBe(true)
    }
    expect(ar.dateFormat).toBe('dd/mm/yy')
  })

  it('English has English names and Sunday first', () => {
    const en = PRIME_LOCALES.en
    expect(en.firstDayOfWeek).toBe(0)
    expect(en.dayNames?.[0]).toBe('Sunday')
    expect(en.monthNames?.[0]).toBe('January')
    expect(en.dateFormat).toBe('dd/mm/yy')
  })

  it('translates the datepicker control names in both languages', () => {
    const keys = [
      'chooseMonth',
      'chooseYear',
      'prevMonth',
      'nextMonth'
    ] as const
    for (const key of keys) {
      expect(ARABIC.test(PRIME_LOCALES.ar[key] ?? '')).toBe(true)
      expect(PRIME_LOCALES.en[key]).toBeTruthy()
      expect(ARABIC.test(PRIME_LOCALES.en[key] ?? '')).toBe(false)
    }
  })

  it('translates the paginator and select aria labels in both languages', () => {
    const keys = [
      'firstPageLabel',
      'prevPageLabel',
      'nextPageLabel',
      'lastPageLabel',
      'rowsPerPageLabel',
      'jumpToPageDropdownLabel',
      'pageLabel',
      'listLabel',
      'selectAll',
      'unselectAll',
      'close'
    ] as const
    for (const key of keys) {
      expect(ARABIC.test(PRIME_LOCALES.ar.aria?.[key] ?? '')).toBe(true)
      expect(PRIME_LOCALES.en.aria?.[key]).toBeTruthy()
      expect(ARABIC.test(PRIME_LOCALES.en.aria?.[key] ?? '')).toBe(false)
    }
    expect(PRIME_LOCALES.ar.aria?.pageLabel).toContain('{page}')
    expect(PRIME_LOCALES.en.aria?.pageLabel).toContain('{page}')
  })

  it('no locale string has Arabic-Indic digits', () => {
    for (const lang of ['ar', 'en'] as const) {
      for (const s of strings(PRIME_LOCALES[lang])) {
        expect(ARABIC_INDIC.test(s)).toBe(false)
      }
    }
  })

  it('applyPrimeLocale re-applies after every language toggle', () => {
    const setTranslation = jest.fn()
    const primeng = { setTranslation } as unknown as PrimeNG
    applyPrimeLocale(primeng, 'en')
    applyPrimeLocale(primeng, 'ar')
    applyPrimeLocale(primeng, 'en')
    expect(setTranslation).toHaveBeenCalledTimes(3)
    expect(setTranslation.mock.calls.map((c) => c[0])).toEqual([
      PRIME_LOCALES.en,
      PRIME_LOCALES.ar,
      PRIME_LOCALES.en
    ])
  })
})
