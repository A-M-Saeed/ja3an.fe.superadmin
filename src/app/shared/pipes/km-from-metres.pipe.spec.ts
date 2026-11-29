import { TestBed } from '@angular/core/testing'
import { TranslocoService } from '@jsverse/transloco'
import ar from '../../../assets/i18n/ar.json'
import en from '../../../assets/i18n/en.json'
import { KmFromMetresPipe } from './km-from-metres.pipe'

describe('KmFromMetresPipe', () => {
  let pipe: KmFromMetresPipe
  let transloco: TranslocoService

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [KmFromMetresPipe] })
    transloco = TestBed.inject(TranslocoService)
    transloco.setTranslation(en, 'en')
    transloco.setTranslation(ar, 'ar')
    transloco.setActiveLang('en')
    pipe = TestBed.inject(KmFromMetresPipe)
  })

  it('shows 8000 m as 8 km', () => {
    expect(pipe.transform(8000)).toBe('8 km')
  })

  it('keeps up to two decimals and thousands separators', () => {
    expect(pipe.transform(1500)).toBe('1.5 km')
    expect(pipe.transform(20000)).toBe('20 km')
    expect(pipe.transform(1_234_567)).toBe('1,234.57 km')
  })

  it('uses Latin digits and the Arabic km word in Arabic', () => {
    transloco.setActiveLang('ar')
    const out = pipe.transform(8000)
    expect(out).toBe(`8 ${ar.COMMON.km}`)
    expect(/[٠-٩]/.test(out)).toBe(false)
  })

  it('returns an empty string for a missing or invalid value', () => {
    expect(pipe.transform(null)).toBe('')
    expect(pipe.transform(undefined)).toBe('')
    expect(pipe.transform(Number.NaN)).toBe('')
  })
})
