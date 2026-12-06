import { TestBed } from '@angular/core/testing'
import { TranslocoService } from '@jsverse/transloco'
import ar from '../../../assets/i18n/ar.json'
import en from '../../../assets/i18n/en.json'
import { AppDatePipe } from './app-date.pipe'
import { CompactNumberPipe } from './compact-number.pipe'
import { KmFromMetresPipe } from './km-from-metres.pipe'
import { MoneyPipe } from './money.pipe'

const ARABIC_INDIC = /[٠-٩۰-۹]/

describe('Latin digits in every language (SC-018)', () => {
  let transloco: TranslocoService

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [MoneyPipe, CompactNumberPipe, AppDatePipe, KmFromMetresPipe]
    })
    transloco = TestBed.inject(TranslocoService)
    transloco.setTranslation(en, 'en')
    transloco.setTranslation(ar, 'ar')
  })

  const run = <T>(fn: () => T): { ar: T; en: T } => {
    const result = {} as { ar: T; en: T }
    for (const lang of ['ar', 'en'] as const) {
      transloco.setActiveLang(lang)
      result[lang] = fn()
    }
    return result
  }

  it('money: 2 decimals, currency word, same digits in ar and en', () => {
    const pipe = TestBed.inject(MoneyPipe)
    const out = run(() => pipe.transform(1234.5, 'EGP'))
    expect(out.en).toBe('1,234.50 EGP')
    expect(out.ar).toBe('1,234.50 ج.م')
    expect(ARABIC_INDIC.test(out.ar)).toBe(false)
    const num = (t: string) => /\d[\d.,]*\d/.exec(t)?.[0]
    expect(num(out.ar)).toBe(num(out.en))
  })

  it('money: unknown currency shows the raw code and never hardcodes EGP', () => {
    const pipe = TestBed.inject(MoneyPipe)
    expect(pipe.transform(5, 'AED')).toBe('5.00 AED')
    expect(pipe.transform(5, 'ab')).toBe('5.00 ab')
    expect(pipe.transform(5)).toBe('5.00')
  })

  it('compactNumber: Latin digits and optional K/M', () => {
    const pipe = TestBed.inject(CompactNumberPipe)
    const out = run(() => pipe.transform(1234567))
    expect(out.ar).toBe('1,234,567')
    expect(out.ar).toBe(out.en)
    expect(ARABIC_INDIC.test(out.ar)).toBe(false)
    expect(pipe.transform(1500, true)).toBe('1.5K')
    expect(pipe.transform(2_500_000, true)).toBe('2.5M')
    expect(pipe.transform(999, true)).toBe('999')
  })

  it('appDate: dd/MM/yyyy with Cairo time for an instant near midnight', () => {
    const pipe = TestBed.inject(AppDatePipe)
    // 22:30 UTC is 00:30 the next day in Cairo (+02:00).
    const instant = '2026-11-28T22:30:00+00:00'
    const out = run(() => pipe.transform(instant, { time: true }))
    expect(out.en).toBe('29/11/2026 00:30')
    expect(out.ar).toBe(out.en)
    expect(ARABIC_INDIC.test(out.ar)).toBe(false)
  })

  it('appDate: a Cairo date-only string is not zone shifted', () => {
    const pipe = TestBed.inject(AppDatePipe)
    expect(pipe.transform('2026-11-28')).toBe('28/11/2026')
    expect(pipe.transform('2026-11-28', { time: true })).toBe('28/11/2026')
  })

  it('appDate long: month name follows the language, digits stay Latin', () => {
    const pipe = TestBed.inject(AppDatePipe)
    const out = run(() => pipe.transform('2026-11-28', { long: true }))
    expect(out.en).toContain('November')
    expect(out.ar).toContain('نوفمبر')
    expect(out.ar).toContain('28')
    expect(out.ar).toContain('2026')
    expect(ARABIC_INDIC.test(out.ar)).toBe(false)
  })

  it('appDate: empty and invalid input give an empty string', () => {
    const pipe = TestBed.inject(AppDatePipe)
    expect(pipe.transform(null)).toBe('')
    expect(pipe.transform('2026-11-28T10:00:00')).toBe('')
  })

  it('kmFromMetres: Latin digits, Arabic km word in Arabic', () => {
    const pipe = TestBed.inject(KmFromMetresPipe)
    const out = run(() => pipe.transform(12500))
    expect(out.en).toBe('12.5 km')
    expect(out.ar).toBe(`12.5 ${ar.COMMON.km}`)
    expect(ARABIC_INDIC.test(out.ar)).toBe(false)
  })

  it('period labels: Arabic words, no digits of any script', () => {
    const labels = [
      ar.PERIOD.today,
      ar.PERIOD.last7,
      ar.PERIOD.last30,
      ar.PERIOD.thisMonth,
      ar.PERIOD.custom
    ]
    for (const label of labels) {
      expect(/[؀-ۿ]/.test(label)).toBe(true)
      expect(ARABIC_INDIC.test(label)).toBe(false)
    }
  })
})
