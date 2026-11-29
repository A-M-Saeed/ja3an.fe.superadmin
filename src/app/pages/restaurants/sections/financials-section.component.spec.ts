import { ComponentFixture, TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { Observable, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { RESTAURANTS_API } from '../restaurants-api'
import { RestaurantsApi } from '../restaurants-api.types'
import { Expense, Financials, Shift } from '../restaurant-financials.types'
import { RestaurantFinancialsStore } from '../restaurant-financials.store'
import { FinancialsSectionComponent } from './financials-section.component'

const closed: Shift = {
  id: 's1',
  branchId: 'b1',
  branchNameEn: 'Maadi',
  branchNameAr: null,
  status: 'Closed',
  openedByName: 'Mona',
  openedAt: '2026-11-01T10:00:00+02:00',
  closedAt: '2026-11-01T18:00:00+02:00',
  openingCash: 100,
  closingCash: 1234.5,
  expectedCash: 1300,
  difference: -65.5,
  differenceNote: 'Short change',
  cashSales: 800,
  nonCashSales: 400.25,
  reviewedByName: 'Reviewer Rana',
  reviewedAt: '2026-11-02T09:00:00+02:00'
}

const open: Shift = {
  id: 's2',
  branchId: 'b2',
  branchNameEn: 'Zamalek',
  status: 'Open',
  openedByName: 'Omar',
  openedAt: '2026-11-02T10:00:00+02:00',
  closedAt: null,
  openingCash: 50,
  closingCash: null,
  expectedCash: null,
  difference: null,
  differenceNote: null,
  cashSales: 0,
  nonCashSales: 0,
  reviewedByName: null,
  reviewedAt: null
}

const expense: Expense = {
  id: 'e1',
  date: '2026-11-03',
  categoryName: 'Supplies',
  amount: 75.5,
  notes: 'Napkins'
}

function make(over: Partial<Financials> = {}): Financials {
  return {
    from: '2026-11-01',
    to: '2026-11-30',
    currency: 'USD',
    shifts: [closed, open],
    expenses: [expense],
    // deliberately not the sum of the rows
    totals: { shiftCount: 1500, totalSales: 98765.4, expensesTotal: 4321 },
    isTruncated: false,
    ...over
  }
}

describe('FinancialsSectionComponent', () => {
  let fixture: ComponentFixture<FinancialsSectionComponent>
  let calls: number
  const el = (): HTMLElement => fixture.nativeElement
  const text = (): string => (el().textContent ?? '').replace(/\s+/g, ' ')

  async function settle(): Promise<void> {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  async function render(
    fn: () => Observable<Financials>
  ): Promise<RestaurantFinancialsStore> {
    calls = 0
    const api = {
      getFinancials: () => {
        calls++
        return fn()
      }
    } as unknown as RestaurantsApi
    TestBed.configureTestingModule({
      imports: [
        FinancialsSectionComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        provideNoopAnimations(),
        RestaurantFinancialsStore,
        { provide: RESTAURANTS_API, useValue: api }
      ]
    })
    const store = TestBed.inject(RestaurantFinancialsStore)
    store.load('r1')
    fixture = TestBed.createComponent(FinancialsSectionComponent)
    await settle()
    return store
  }

  it('shows the response totals above the tables, not summed rows', async () => {
    await render(() => of(make()))
    const totals = el().querySelector('.fin__totals')!
    const table = el().querySelector('.fin__shifts')!
    expect(
      totals.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(totals.textContent).toContain('1500')
    expect(totals.textContent).toContain('98,765.40 USD')
    expect(totals.textContent).toContain('4,321.00 USD')
  })

  it('formats every amount with the response currency and 2 decimals', async () => {
    await render(() => of(make()))
    const t = text()
    for (const v of [
      '100.00 USD',
      '1,234.50 USD',
      '1,300.00 USD',
      '-65.50 USD',
      '800.00 USD',
      '400.25 USD',
      '75.50 USD'
    ]) {
      expect(t).toContain(v)
    }
    expect(t).not.toContain('EGP')
  })

  it('has a branch column, a status label and no "closed by" column', async () => {
    await render(() => of(make()))
    const heads = Array.from(el().querySelectorAll('th')).map((h) =>
      (h.textContent ?? '').trim()
    )
    expect(heads).toContain('Branch')
    expect(heads).toContain('Reviewer')
    expect(heads.some((h) => /closed by/i.test(h))).toBe(false)
    expect(text()).toContain('Maadi')
    expect(text()).toContain('Closed')
  })

  it('shows "Not available" for the closing members of an Open shift', async () => {
    await render(() => of(make({ shifts: [open] })))
    const cells = Array.from(
      el().querySelectorAll('.fin__shifts tbody td')
    ).map((c) => (c.textContent ?? '').trim())
    // closed at, closing, expected, difference, note, reviewer
    expect(cells.filter((c) => c === 'Not available')).toHaveLength(6)
    expect(cells).toContain('Open')
    expect(cells).toContain('50.00 USD')
  })

  it('shows the truncation hint only when isTruncated', async () => {
    await render(() => of(make({ isTruncated: true })))
    expect(text()).toContain('Showing the newest records only')
    TestBed.resetTestingModule()
    await render(() => of(make({ isTruncated: false })))
    expect(text()).not.toContain('Showing the newest records only')
  })

  it('shows its own empty states', async () => {
    await render(() =>
      of(
        make({
          shifts: [],
          expenses: [],
          totals: { shiftCount: 0, totalSales: 0, expensesTotal: 0 }
        })
      )
    )
    expect(text()).toContain('There are no shifts in this period.')
    expect(text()).toContain('There are no expenses in this period.')
  })

  it('shows an error with Retry that reloads', async () => {
    let fail = true
    await render(() =>
      fail
        ? throwError(() => new ApiError({ status: 500, code: 'Server.Error' }))
        : of(make())
    )
    expect(text()).toContain('Could not load shifts and expenses.')
    const retry = Array.from(el().querySelectorAll('button')).find((b) =>
      (b.textContent ?? '').includes('Retry')
    )!
    fail = false
    retry.click()
    await settle()
    expect(calls).toBe(2)
    expect(el().querySelector('.fin__totals')).not.toBeNull()
  })

  it('shows "restaurant not found" for a 404', async () => {
    await render(() =>
      throwError(
        () => new ApiError({ status: 404, code: 'Restaurant.NotFound' })
      )
    )
    expect(text()).toContain('Restaurant not found.')
    expect(el().querySelector('.fin__totals')).toBeNull()
  })

  it('scrolls tables inside their own box', async () => {
    await render(() => of(make()))
    expect(el().querySelectorAll('.fin__scroll')).toHaveLength(2)
  })
})
