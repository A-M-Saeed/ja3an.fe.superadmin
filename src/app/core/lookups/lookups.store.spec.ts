import { TestBed } from '@angular/core/testing'
import { TranslocoService } from '@jsverse/transloco'
import { Observable, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { buildLookupsBody } from './mock/lookups-mock.data'
import { LOOKUPS_API } from './lookups-api'
import { Lookups, LookupsApi } from './lookups-api.types'
import { LookupsStore } from './lookups.store'

function setup(
  impl: () => Observable<Lookups> = () => of(buildLookupsBody())
): { store: LookupsStore; calls: () => number } {
  let n = 0
  const api: LookupsApi = {
    getLookups: () => {
      n++
      return impl()
    }
  }
  TestBed.configureTestingModule({
    providers: [{ provide: LOOKUPS_API, useValue: api }, LookupsStore]
  })
  return { store: TestBed.inject(LookupsStore), calls: () => n }
}

describe('LookupsStore', () => {
  it('loads once on creation and exposes the lists', () => {
    const { store, calls } = setup()
    expect(calls()).toBe(1)
    expect(store.status()).toBe('ready')
    expect(store.lookups()?.cuisines).toHaveLength(21)
    expect(TestBed.inject(LookupsStore)).toBe(store)
    expect(calls()).toBe(1)
  })

  it('labels follow the current language with the other as fallback', () => {
    const { store } = setup()
    const transloco = TestBed.inject(TranslocoService)
    transloco.setActiveLang('ar')
    expect(store.label('cuisines', 'EGYPTIAN')).toBe('مصري')
    expect(store.label('priceRanges', '$$$$')).toBe('فاخر')
    expect(store.label('businessTypes', 'CloudKitchen')).toBe('مطبخ سحابي')
    transloco.setActiveLang('en')
    expect(store.label('cuisines', 'EGYPTIAN')).toBe('Egyptian')
    expect(store.label('priceRanges', '$$')).toBe('Moderate')
  })

  it('shows the RAW CODE for a code missing from the response', () => {
    const { store } = setup()
    expect(store.label('cuisines', 'MARTIAN')).toBe('MARTIAN')
    expect(store.label('priceRanges', '5')).toBe('5')
    expect(store.label('businessTypes', null)).toBe('')
  })

  it('shows the raw code while the lists are not loaded', () => {
    const { store } = setup(() => throwError(() => new Error('x')))
    expect(store.lookups()).toBeNull()
    expect(store.label('cuisines', 'EGYPTIAN')).toBe('EGYPTIAN')
  })

  it('options(cuisines) feeds a dropdown in list order (nameEn ascending)', () => {
    const { store } = setup()
    TestBed.inject(TranslocoService).setActiveLang('en')
    const o = store.options('cuisines')
    expect(o).toHaveLength(21)
    expect(o[0]).toEqual({ code: 'AMERICAN', label: 'American' })
    expect(store.options('priceRanges').map((p) => p.code)).toEqual([
      '$',
      '$$',
      '$$$',
      '$$$$'
    ])
  })

  it('options keeps an unknown stored code as an extra raw-labelled option', () => {
    const { store } = setup()
    const o = store.options('cuisines', 'MARTIAN')
    expect(o).toHaveLength(22)
    expect(o[21]).toEqual({ code: 'MARTIAN', label: 'MARTIAN' })
    expect(store.options('cuisines', 'EGYPTIAN')).toHaveLength(21)
  })

  it('has its own error state and Retry', () => {
    let fail = true
    const { store, calls } = setup(() =>
      fail
        ? throwError(() => new ApiError({ status: 500, code: 'Unknown' }))
        : of(buildLookupsBody())
    )
    expect(store.status()).toBe('error')
    expect(store.hasError()).toBe(true)
    expect(store.errorCode()).toBe('Unknown')
    fail = false
    store.retry()
    expect(calls()).toBe(2)
    expect(store.status()).toBe('ready')
    expect(store.hasError()).toBe(false)
  })
})
