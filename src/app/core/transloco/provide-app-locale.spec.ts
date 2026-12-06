import { TestBed } from '@angular/core/testing'
import { PrimeNG } from 'primeng/config'
import { LanguageService } from './language.service'
import { provideAppLocale } from './provide-app-locale'

describe('provideAppLocale', () => {
  beforeEach(() => {
    localStorage.clear()
    TestBed.configureTestingModule({ providers: [provideAppLocale()] })
  })

  function setup() {
    const primeng = TestBed.inject(PrimeNG)
    const spy = jest.spyOn(primeng, 'setTranslation')
    TestBed.tick()
    return { spy, language: TestBed.inject(LanguageService) }
  }

  it('applies the locale once at startup', () => {
    const { spy } = setup()
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy.mock.calls[0][0].firstDayOfWeek).toBe(6)
  })

  it('applies it again after every language change', () => {
    const { spy, language } = setup()
    language.set('en')
    TestBed.tick()
    expect(spy).toHaveBeenCalledTimes(2)
    expect(spy.mock.calls[1][0].firstDayOfWeek).toBe(0)
    language.set('ar')
    TestBed.tick()
    expect(spy).toHaveBeenCalledTimes(3)
  })

  it('keeps dateFormat dd/mm/yy and Latin digits only', () => {
    const { spy, language } = setup()
    language.set('en')
    TestBed.tick()
    for (const [translation] of spy.mock.calls) {
      expect(translation.dateFormat).toBe('dd/mm/yy')
      expect(JSON.stringify(translation)).not.toMatch(/[٠-٩۰-۹]/)
    }
  })
})
