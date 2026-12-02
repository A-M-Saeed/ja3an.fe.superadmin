import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco'
import { Observable, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { BarChartComponent } from '@shared/components/bar-chart/bar-chart.component'
import { LineChartComponent } from '@shared/components/line-chart/line-chart.component'
import ar from '../../../assets/i18n/ar.json'
import en from '../../../assets/i18n/en.json'
import { REVENUE_API } from './revenue-api'
import {
  RevenueApi,
  RevenueDataQuality,
  RevenueSeries,
  RevenueSummary
} from './revenue-api.types'
import { RevenuePageComponent } from './revenue.page'
import { RevenueStore } from './revenue.store'

// p-chart needs a canvas, which jsdom does not have: stand-ins keep the data.
@Component({
  selector: 'app-line-chart',
  template: '<div class="stub-line">{{ ariaLabel() }}</div>',
  changeDetection: ChangeDetectionStrategy.OnPush
})
class LineStub {
  data = input<unknown>()
  ariaLabel = input<string>()
}

@Component({
  selector: 'app-bar-chart',
  template: '<div class="stub-bar">{{ ariaLabel() }}</div>',
  changeDetection: ChangeDetectionStrategy.OnPush
})
class BarStub {
  data = input<unknown>()
  ariaLabel = input<string>()
}

const summary: RevenueSummary = {
  from: '2026-10-30',
  to: '2026-11-28',
  currency: 'EGP',
  totalInclVat: 1140,
  totalExclVat: 1000,
  vatAmount: 140,
  payingRestaurants: 4,
  failedPaymentAttempts: 2,
  failedAttempts: {
    total: 2,
    byReason: [
      {
        reason: '<b>Payment declined by the issuing bank</b>',
        count: 1,
        share: 0.5
      },
      { reason: 'Insufficient funds', count: 1, share: 0.5 }
    ],
    byRail: [
      { rail: 'Card', count: 1 },
      { rail: null, count: 1 }
    ],
    retried: 1,
    topRestaurants: [
      { restaurantId: 'r1', name: 'Pizza Hub', count: 1 },
      { restaurantId: 'r2', name: null, count: 1 }
    ]
  }
}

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

const series: RevenueSeries = {
  granularity: 'day',
  currency: 'EGP',
  points: [
    {
      date: '2026-11-01',
      inclVat: 1140,
      exclVat: 1000,
      byPaymentType: {
        newSubscription: 1000,
        renewal: 0,
        planChange: 0,
        addOn: 0
      }
    }
  ],
  paymentTypeTotals: {
    newSubscription: 1000,
    renewal: 0,
    planChange: 0,
    addOn: 0
  }
}

describe('RevenuePageComponent', () => {
  let fixture: ComponentFixture<RevenuePageComponent>
  let api: RevenueApi
  const el = (): HTMLElement => fixture.nativeElement

  async function render(over: Partial<RevenueApi> = {}): Promise<void> {
    api = {
      getSummary: over.getSummary ?? (() => of(summary)),
      getSeries: over.getSeries ?? (() => of(series)),
      getDataQuality: over.getDataQuality ?? (() => of(quality(2))),
      getDataQualityItems:
        over.getDataQualityItems ??
        (() => of({ items: [], pageNumber: 1, pageSize: 10, totalCount: 0 }))
    }
    TestBed.configureTestingModule({
      imports: [
        RevenuePageComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [RevenueStore, { provide: REVENUE_API, useValue: api }]
    })
    TestBed.overrideComponent(RevenuePageComponent, {
      remove: { imports: [LineChartComponent, BarChartComponent] },
      add: { imports: [LineStub, BarStub] }
    })
    fixture = TestBed.createComponent(RevenuePageComponent)
    await settle()
  }

  async function settle(): Promise<void> {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  const tiles = (): string[] =>
    Array.from(el().querySelectorAll('app-stat-tile')).map((t) =>
      (t.textContent ?? '').replace(/\s+/g, ' ').trim()
    )

  it('renders the heading, five figures and both charts', async () => {
    await render()
    expect(el().querySelector('h1')?.textContent?.trim()).toBe('Revenue')
    const t = tiles()
    expect(t).toHaveLength(5)
    expect(t[0]).toContain('Total including VAT')
    expect(t[0]).toContain('1,140.00 EGP')
    expect(t[1]).toContain('1,000.00 EGP')
    expect(t[2]).toContain('140.00 EGP')
    expect(t[3]).toContain('Paying restaurants')
    expect(t[3]).toContain('4')
    expect(t[4]).toContain('Failed payment attempts')
    expect(t[4]).toContain('2')
    expect(el().querySelectorAll('app-viz-card')).toHaveLength(2)
    expect(el().querySelector('.stub-line')).not.toBeNull()
    expect(el().querySelector('.stub-bar')).not.toBeNull()
  })

  it('never shows profit, refund or net income wording in either language', async () => {
    await render()
    const transloco = TestBed.inject(TranslocoService)
    for (const lang of ['en', 'ar']) {
      transloco.setActiveLang(lang)
      await settle()
      const text = (el().textContent ?? '').toLowerCase()
      expect(text).not.toMatch(/profit|refund|net income|ربح|أرباح|مرتجع|صافي/)
    }
  })

  it('shows the empty message in both cards when there are no payments', async () => {
    const empty: RevenueSeries = {
      ...series,
      points: series.points.map((p) => ({ ...p, inclVat: 0, exclVat: 0 })),
      paymentTypeTotals: {
        newSubscription: 0,
        renewal: 0,
        planChange: 0,
        addOn: 0
      }
    }
    await render({ getSeries: () => of(empty) })
    expect(el().textContent).toContain('No payments in this period')
    expect(el().querySelector('.stub-line')).toBeNull()
  })

  it('a series failure shows one error with Retry in both charts and keeps the figures', async () => {
    let fail = true
    await render({
      getSeries: (): Observable<RevenueSeries> =>
        fail
          ? throwError(() => new ApiError({ status: 500, code: 'Server' }))
          : of(series)
    })
    const cards = Array.from(el().querySelectorAll('app-viz-card'))
    expect(cards.every((c) => c.querySelector('[role="alert"]'))).toBe(true)
    expect(tiles()[0]).toContain('1,140.00 EGP')
    const retry = cards[0].querySelector('button') as HTMLButtonElement
    fail = false
    retry.click()
    await settle()
    expect(el().querySelector('.stub-line')).not.toBeNull()
    expect(el().querySelector('.stub-bar')).not.toBeNull()
  })

  it('a summary failure shows an error with Retry on the figures only', async () => {
    await render({
      getSummary: () =>
        throwError(() => new ApiError({ status: 500, code: 'Server' }))
    })
    const alerts = el().querySelectorAll('app-stat-tile [role="alert"]')
    expect(alerts).toHaveLength(5)
    expect(el().querySelector('.stub-line')).not.toBeNull()
    expect(el().querySelector('app-viz-card [role="alert"]')).toBeNull()
  })

  describe('failed payment attempts card', () => {
    const card = (): HTMLElement =>
      el().querySelector('app-failed-attempts-card') as HTMLElement

    it('shows reasons as plain text with the full text in the title', async () => {
      await render()
      const labels = Array.from(card().querySelectorAll('.fail__label'))
      const reason = labels[0] as HTMLElement
      expect(reason.textContent).toContain('<b>Payment declined')
      expect(reason.getAttribute('title')).toBe(
        '<b>Payment declined by the issuing bank</b>'
      )
      // Never rendered as markup.
      expect(card().querySelector('b')).toBeNull()
      expect(card().textContent).toContain('50%')
    })

    it('shows rails translated with an unknown bucket, retried and the total', async () => {
      await render()
      const text = card().textContent ?? ''
      expect(text).toContain('2 failed attempts')
      expect(text).toContain(
        '1 failed attempts on payments that failed 2 or more times'
      )
      expect(text).toContain('Card')
      expect(text).toContain('Unknown')
    })

    it('uses a neutral label for a restaurant with no name', async () => {
      await render()
      const text = card().textContent ?? ''
      expect(text).toContain('Pizza Hub')
      expect(text).toContain('Restaurant not found')
    })

    it('shows the empty message when nothing failed', async () => {
      await render({
        getSummary: () =>
          of({
            ...summary,
            failedPaymentAttempts: 0,
            failedAttempts: {
              total: 0,
              byReason: [],
              byRail: [],
              retried: 0,
              topRestaurants: []
            }
          })
      })
      expect(card().textContent).toContain('No failed payment attempts')
    })

    it('hides the card when the summary has no failedAttempts', async () => {
      await render({
        getSummary: () => of({ ...summary, failedAttempts: undefined })
      })
      expect(el().querySelector('app-failed-attempts-card')).toBeNull()
    })

    it('shows a neutral label for a null reason and keeps every row', async () => {
      await render({
        getSummary: () =>
          of({
            ...summary,
            failedAttempts: {
              ...summary.failedAttempts!,
              byReason: [
                { reason: '', count: 1, share: 0.5 },
                { reason: '', count: 1, share: 0.5 }
              ]
            }
          })
      })
      const labels = Array.from(card().querySelectorAll('.fail__label'))
      expect(labels[0].textContent).toContain('Unknown reason')
      expect(labels[1].textContent).toContain('Unknown reason')
    })

    it('a summary failure shows an error with Retry inside the card', async () => {
      await render({
        getSummary: () =>
          throwError(() => new ApiError({ status: 500, code: 'Server' }))
      })
      expect(card().querySelector('[role="alert"]')).not.toBeNull()
    })
  })

  describe('data quality card', () => {
    const card = (): HTMLElement =>
      el().querySelector('app-data-quality-card') as HTMLElement

    it('warns with the total issue count and each check with its amount', async () => {
      await render()
      const text = (card().textContent ?? '').replace(/\s+/g, ' ')
      expect(text).toContain('2 data issues found')
      expect(text).toContain('Tax rate is not 14%')
      expect(text).toContain('114.00 EGP')
      expect(card().querySelectorAll('li')).toHaveLength(6)
    })

    it('marks all-time checks with a note', async () => {
      await render()
      const items = Array.from(card().querySelectorAll('li'))
      const withNote = items.filter((li) =>
        (li.textContent ?? '').includes('All time')
      )
      expect(withNote).toHaveLength(3)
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

    it('shows the good state when every check is clear', async () => {
      await render({ getDataQuality: () => of(quality(0)) })
      expect(card().textContent).toContain('All checks passed')
      expect(card().textContent).not.toMatch(/\d+ data issues found/)
    })

    it('a failure shows its own error and Retry and leaves the rest of the page', async () => {
      let fail = true
      await render({
        getDataQuality: (): Observable<RevenueDataQuality> =>
          fail
            ? throwError(() => new ApiError({ status: 500, code: 'Server' }))
            : of(quality(0))
      })
      expect(card().querySelector('[role="alert"]')).not.toBeNull()
      expect(tiles()[0]).toContain('1,140.00 EGP')
      expect(el().querySelector('.stub-line')).not.toBeNull()
      expect(
        el().querySelector('app-failed-attempts-card [role="alert"]')
      ).toBeNull()
      const retry = card().querySelector('button') as HTMLButtonElement
      fail = false
      retry.click()
      await settle()
      expect(card().textContent).toContain('All checks passed')
    })
  })
})
