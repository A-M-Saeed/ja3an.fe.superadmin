import { TestBed } from '@angular/core/testing'
import { TranslocoService } from '@jsverse/transloco'
import { translateIfLoaded } from './translation-ready'

describe('translateIfLoaded', () => {
  it('returns null and never warns while the active language is not loaded', () => {
    const transloco = TestBed.inject(TranslocoService)
    const warn = jest.spyOn(console, 'warn').mockReturnValue(undefined)
    transloco.setActiveLang('en')
    expect(translateIfLoaded(transloco, 'COMMON.currency.EGP')).toBeNull()
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('returns the text once the language is loaded', () => {
    const transloco = TestBed.inject(TranslocoService)
    transloco.setTranslation({ COMMON: { currency: { EGP: 'EGP' } } }, 'en')
    transloco.setActiveLang('en')
    expect(translateIfLoaded(transloco, 'COMMON.currency.EGP')).toBe('EGP')
  })

  it('returns null for a key that is missing', () => {
    const transloco = TestBed.inject(TranslocoService)
    transloco.setTranslation({ A: 'a' }, 'en')
    transloco.setActiveLang('en')
    expect(translateIfLoaded(transloco, 'B')).toBeNull()
  })
})
