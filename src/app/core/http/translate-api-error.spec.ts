import { TestBed } from '@angular/core/testing'
import { TranslocoService } from '@jsverse/transloco'
import { ApiError } from './api-error'
import { translateApiError } from './translate-api-error'
import arJson from '../../../assets/i18n/ar.json'
import enJson from '../../../assets/i18n/en.json'

const en = {
  ERRORS: {
    Unknown: 'Unknown text',
    Validation: 'Generic validation',
    Grant: {
      Expired: 'Expired text',
      AlreadyStarted: 'Handled by {{name}}',
      HolderChanged: 'Now {{name}}',
      NotHolder: 'Taken by {{name}}'
    },
    Error: { Restaurant: { Logo: { Type: 'Logo type', Size: 'Logo size' } } },
    OutsideEgypt: 'Outside Egypt',
    nameAr: 'Arabic name rule',
    from: 'From rule'
  }
}

describe('translateApiError', () => {
  let transloco: TranslocoService

  beforeEach(() => {
    transloco = TestBed.inject(TranslocoService)
    transloco.setTranslation(en, 'en')
    transloco.setActiveLang('en')
  })

  const err = (code: string, extra: Partial<ApiError> = {}) =>
    Object.assign(new ApiError({ status: 400, code }), extra)

  it('resolves nested ERRORS keys', () => {
    expect(translateApiError(err('Grant.Expired'), transloco)).toBe(
      'Expired text'
    )
  })

  it('takes {name} from the holder for the three holder codes', () => {
    for (const [code, text] of [
      ['Grant.AlreadyStarted', 'Handled by Sara'],
      ['Grant.HolderChanged', 'Now Sara'],
      ['Grant.NotHolder', 'Taken by Sara']
    ]) {
      const e = new ApiError({
        status: 409,
        code,
        holder: { id: '1', name: 'Sara' }
      })
      expect(translateApiError(e, transloco)).toBe(text)
    }
  })

  it('lets explicit params win', () => {
    const e = new ApiError({
      status: 409,
      code: 'Grant.AlreadyStarted',
      holder: { id: '1', name: 'Sara' }
    })
    expect(translateApiError(e, transloco, { name: 'Omar' })).toBe(
      'Handled by Omar'
    )
  })

  it('maps field errors by property name', () => {
    const e = new ApiError({
      status: 400,
      code: 'Validation',
      validationErrors: [{ code: 'nameAr', message: 'raw' }]
    })
    expect(translateApiError(e, transloco)).toBe('Arabic name rule')
  })

  it('AggregateError shows the field texts first, then the generic text', () => {
    const withFields = new ApiError({
      status: 400,
      code: 'AggregateError',
      message: 'Multiple errors occurred.',
      validationErrors: [
        { code: 'nameAr', message: 'raw' },
        { code: 'from', message: 'raw' }
      ]
    })
    expect(translateApiError(withFields, transloco)).toBe('Arabic name rule')
    transloco.setTranslation(
      { ERRORS: { ...en.ERRORS, AggregateError: 'Aggregate text' } },
      'en'
    )
    const unknownFields = new ApiError({
      status: 400,
      code: 'AggregateError',
      message: 'Multiple errors occurred.',
      validationErrors: [{ code: 'zzz', message: 'raw' }]
    })
    expect(translateApiError(unknownFields, transloco)).toBe('Aggregate text')
  })

  it('a single field error (code = the property name) maps by that name', () => {
    const e = new ApiError({
      status: 400,
      code: 'nameAr',
      validationErrors: [{ code: 'nameAr', message: 'raw' }]
    })
    expect(translateApiError(e, transloco)).toBe('Arabic name rule')
  })

  it('maps indexed row fields to their base key', () => {
    const e = new ApiError({
      status: 400,
      code: 'Validation',
      validationErrors: [{ code: 'days[2].from', message: 'raw' }]
    })
    expect(translateApiError(e, transloco)).toBe('From rule')
  })

  it('matches logo errors tolerantly by type or size', () => {
    expect(
      translateApiError(err('Error.Restaurant.Logo.InvalidType'), transloco)
    ).toBe('Logo type')
    expect(
      translateApiError(err('Error.Restaurant.Logo.TooLarge'), transloco)
    ).toBe('Logo size')
    expect(
      translateApiError(err('Error.Restaurant.Logo.FileSize'), transloco)
    ).toBe('Logo size')
  })

  it('matches OutsideEgypt on error.code and on validationErrors[].code', () => {
    expect(
      translateApiError(err('Error.Branch.Location.OutsideEgypt'), transloco)
    ).toBe('Outside Egypt')
    const e = new ApiError({
      status: 400,
      code: 'Validation',
      validationErrors: [{ code: 'OutsideEgypt', message: 'x' }]
    })
    expect(translateApiError(e, transloco)).toBe('Outside Egypt')
  })

  it('falls back to the server message', () => {
    const e = new ApiError({
      status: 400,
      code: 'Some.Other.Code',
      message: 'Server says no'
    })
    expect(translateApiError(e, transloco)).toBe('Server says no')
  })

  it('falls back to ERRORS.Unknown and never returns a raw dotted key', () => {
    const e = new ApiError({
      status: 400,
      code: 'Some.Other.Code',
      message: 'Error.Some.Key'
    })
    const text = translateApiError(e, transloco)
    expect(text).toBe('Unknown text')
    expect(text).not.toMatch(/^[A-Za-z]+(\.\w+)+$/)
  })
})

describe('translateApiError with the real dictionaries', () => {
  const CODES: [string, number][] = [
    ['SuperAdmin.Paging.Invalid', 400],
    ['SuperAdmin.Range.Invalid', 400],
    ['SuperAdmin.Range.TooLong', 400],
    ['SuperAdmin.Range.FutureDate', 400],
    ['SuperAdmin.Validation.Failed', 400],
    ['SuperAdmin.Users.InvalidUserType', 400],
    ['SuperAdmin.Revenue.InvalidCheckCode', 400],
    ['SuperAdmin.Users.ResetNotAllowed', 403],
    ['SuperAdmin.Users.NoIdentityAccount', 409],
    ['503', 503],
    ['AggregateError', 400],
    ['Restaurant.NotFound', 404]
  ]

  it.each([
    ['en', enJson],
    ['ar', arJson]
  ] as const)(
    '%s has a text for every super-admin error code',
    (lang, dict) => {
      const transloco = TestBed.inject(TranslocoService)
      transloco.setTranslation(dict as never, lang)
      transloco.setActiveLang(lang)
      for (const [code, status] of CODES) {
        const text = translateApiError(
          new ApiError({ status, code, message: 'SERVER-MESSAGE' }),
          transloco
        )
        expect(text).not.toBe('SERVER-MESSAGE')
        expect(text).not.toBe(dict.ERRORS.Unknown)
        expect(text).not.toBe(code)
      }
    }
  )
})
