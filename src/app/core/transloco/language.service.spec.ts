import { TestBed } from '@angular/core/testing'
import { TranslocoService } from '@jsverse/transloco'
import { LanguageService } from './language.service'

function create(): LanguageService {
  return TestBed.inject(LanguageService)
}

describe('LanguageService', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.lang = ''
    document.documentElement.dir = ''
  })

  it('defaults to Arabic on the first visit', () => {
    const svc = create()
    expect(svc.lang()).toBe('ar')
    expect(document.documentElement.lang).toBe('ar')
    expect(document.documentElement.dir).toBe('rtl')
  })

  it('toggle sets lang and dir together and activates the Transloco language', () => {
    const svc = create()
    const transloco = TestBed.inject(TranslocoService)
    svc.toggle()
    expect(svc.lang()).toBe('en')
    expect(svc.dir()).toBe('ltr')
    expect(document.documentElement.lang).toBe('en')
    expect(document.documentElement.dir).toBe('ltr')
    expect(transloco.getActiveLang()).toBe('en')
    svc.toggle()
    expect(svc.lang()).toBe('ar')
    expect(document.documentElement.dir).toBe('rtl')
  })

  it('persists to sa_lang', () => {
    const svc = create()
    svc.set('en')
    expect(localStorage.getItem('sa_lang')).toBe('en')
  })

  it('restores the stored language on reload', () => {
    localStorage.setItem('sa_lang', 'en')
    const svc = create()
    expect(svc.lang()).toBe('en')
    expect(document.documentElement.dir).toBe('ltr')
  })

  it('ignores an unknown stored value', () => {
    localStorage.setItem('sa_lang', 'fr')
    expect(create().lang()).toBe('ar')
  })
})
