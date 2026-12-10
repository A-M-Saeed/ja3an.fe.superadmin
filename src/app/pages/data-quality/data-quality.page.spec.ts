import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { By } from '@angular/platform-browser'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { Observable, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { PeriodFilterComponent } from '@shared/components/period-filter/period-filter.component'
import ar from '../../../assets/i18n/ar.json'
import en from '../../../assets/i18n/en.json'
import { DATA_QUALITY_API } from './data-quality-api'
import { DataQualityApi, RevenueDataQuality } from './data-quality-api.types'
import { DataQualityPageComponent } from './data-quality.page'
import { DataQualityStore } from './data-quality.store'

const quality = (count: number): RevenueDataQuality => ({
  from: '2026-10-30',
  to: '2026-11-28',
  currency: 'EGP',
  checks: [
    { code: 'taxMismatch', count: 0, amountAffected: 0, scope: 'period' },
    {
      code: 'taxRateNot14',
      count,
      amountAffected: count * 57,
      scope: 'period'
    },
    {
      code: 'restaurantMissing',
      count: 0,
      amountAffected: 0,
      scope: 'allTime'
    },
    {
      code: 'paidWithoutPaidAt',
      count: 0,
      amountAffected: 0,
      scope: 'allTime'
    },
    {
      code: 'nonEgpOrEmptyCurrency',
      count: 0,
      amountAffected: 0,
      scope: 'period'
    },
    {
      code: 'duplicateInvoiceRows',
      count: 0,
      amountAffected: 0,
      scope: 'allTime'
    }
  ]
})

describe('DataQualityPageComponent', () => {
  let fixture: ComponentFixture<DataQualityPageComponent>
  let calls: { from: string; to: string }[]
  const el = (): HTMLElement => fixture.nativeElement
  const card = (): HTMLElement =>
    el().querySelector('app-data-quality-card') as HTMLElement

  async function settle(): Promise<void> {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  async function render(
    getDataQuality: DataQualityApi['getDataQuality'] = () => of(quality(2))
  ): Promise<void> {
    calls = []
    const api: DataQualityApi = {
      getDataQuality: (q) => {
        calls.push(q)
        return getDataQuality(q)
      },
      getDataQualityItems: () =>
        of({ items: [], pageNumber: 1, pageSize: 10, totalCount: 0 })
    }
    TestBed.configureTestingModule({
      imports: [
        DataQualityPageComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        provideNoopAnimations(),
        DataQualityStore,
        { provide: DATA_QUALITY_API, useValue: api }
      ]
    })
    fixture = TestBed.createComponent(DataQualityPageComponent)
    await settle()
  }

  afterEach(() => fixture?.destroy())

  it('renders the title, the period filter and the checks from the API', async () => {
    await render()
    expect(el().querySelector('h1')?.textContent?.trim()).toBe('Data quality')
    expect(el().querySelector('app-period-filter')).not.toBeNull()
    const text = (card().textContent ?? '').replace(/\s+/g, ' ')
    expect(text).toContain('2 data issues found')
    expect(text).toContain('Tax rate is not 14%')
    expect(text).toContain('114.00 EGP')
    expect(card().querySelectorAll('li')).toHaveLength(6)
  })

  it('marks all-time checks with a note', async () => {
    await render()
    const withNote = Array.from(card().querySelectorAll('li')).filter((li) =>
      (li.textContent ?? '').includes('All time')
    )
    expect(withNote).toHaveLength(3)
  })

  it('shows the good state when every check is clear', async () => {
    await render(() => of(quality(0)))
    expect(card().textContent).toContain('All checks passed')
    expect(card().textContent).not.toMatch(/\d+ data issues found/)
  })

  it('flagged rows expand an explanation; clear rows are not buttons', async () => {
    await render()
    const buttons = card().querySelectorAll('button.dq__row')
    expect(buttons).toHaveLength(1)
    ;(buttons[0] as HTMLButtonElement).click()
    await settle()
    expect(buttons[0].getAttribute('aria-expanded')).toBe('true')
    expect(card().textContent).toContain('What to do')
    expect(card().textContent).toContain('View affected payments')
  })

  it('a failure shows its own error and Retry, and Retry reloads', async () => {
    let fail = true
    await render((): Observable<RevenueDataQuality> =>
      fail
        ? throwError(() => new ApiError({ status: 500, code: 'Server' }))
        : of(quality(0))
    )
    expect(card().querySelector('[role="alert"]')).not.toBeNull()
    const retry = card().querySelector('button') as HTMLButtonElement
    fail = false
    retry.click()
    await settle()
    expect(card().textContent).toContain('All checks passed')
  })

  it('reloads with the new range when the period changes', async () => {
    await render()
    expect(calls).toHaveLength(1)
    const store = TestBed.inject(DataQualityStore)
    const first = store.period().range
    const filter = fixture.debugElement.query(
      By.directive(PeriodFilterComponent)
    ).componentInstance as { choose(value: string): void }
    filter.choose('7d')
    await settle()
    expect(calls).toHaveLength(2)
    expect(calls[1]).not.toEqual(first)
    expect(calls[1]).toEqual(store.period().range)
  })
})
