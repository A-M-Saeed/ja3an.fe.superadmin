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
import { RevenueApi, RevenueSeries, RevenueSummary } from './revenue-api.types'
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
  failedPaymentAttempts: 2
}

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
      getSeries: over.getSeries ?? (() => of(series))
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
})
