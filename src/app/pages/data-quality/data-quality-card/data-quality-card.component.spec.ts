import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { Observable, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { DATA_QUALITY_API } from '../data-quality-api'
import {
  DataQualityApi,
  DataQualityCode,
  DataQualityItem,
  DataQualityItemsPage,
  DataQualityItemsQuery,
  RevenueDataQuality
} from '../data-quality-api.types'
import { DataQualityCardComponent } from './data-quality-card.component'

const report: RevenueDataQuality = {
  from: '2026-10-30',
  to: '2026-11-28',
  currency: 'EGP',
  checks: [
    { code: 'taxMismatch', count: 0, amountAffected: 0, scope: 'period' },
    { code: 'taxRateNot14', count: 2, amountAffected: 171, scope: 'period' },
    {
      code: 'restaurantMissing',
      count: 1,
      amountAffected: 228,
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
      count: 1,
      amountAffected: 28.5,
      scope: 'period'
    },
    {
      code: 'duplicateInvoiceRows',
      count: 0,
      amountAffected: 0,
      scope: 'allTime'
    }
  ]
}

const item = (over: Partial<DataQualityItem> = {}): DataQualityItem => ({
  paymentId: 'abcdef12-0000-4000-8000-000000000001',
  restaurantId: 'r1',
  restaurantName: 'Pizza Hub',
  amount: 57,
  subtotal: 51.82,
  tax: 5.18,
  currency: 'EGP',
  status: 'Paid',
  paidAt: '2026-11-03T22:30:00+00:00',
  invoiceId: 'inv-1',
  createdAt: '2026-11-03T20:00:00Z',
  ...over
})

const page = (items: DataQualityItem[], total = items.length) => ({
  items,
  pageNumber: 1,
  pageSize: 10,
  totalCount: total
})

describe('DataQualityCardComponent', () => {
  let fixture: ComponentFixture<DataQualityCardComponent>
  let calls: { code: DataQualityCode; query: DataQualityItemsQuery }[]
  const el = (): HTMLElement => fixture.nativeElement

  async function settle(): Promise<void> {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  async function render(
    itemsFn: (
      code: DataQualityCode,
      q: DataQualityItemsQuery
    ) => Observable<DataQualityItemsPage> = () => of(page([item()]))
  ): Promise<void> {
    calls = []
    const api = {
      getDataQualityItems: (
        code: DataQualityCode,
        query: DataQualityItemsQuery
      ) => {
        calls.push({ code, query })
        return itemsFn(code, query)
      }
    } as unknown as DataQualityApi
    TestBed.configureTestingModule({
      imports: [
        DataQualityCardComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        provideNoopAnimations(),
        { provide: DATA_QUALITY_API, useValue: api }
      ]
    })
    fixture = TestBed.createComponent(DataQualityCardComponent)
    fixture.componentRef.setInput('report', report)
    fixture.componentRef.setInput('status', 'ready')
    await settle()
  }

  const toggles = (): HTMLButtonElement[] =>
    Array.from(el().querySelectorAll<HTMLButtonElement>('button.dq__row'))
  const toggle = (code: string): HTMLButtonElement =>
    el().querySelector(`#dq-toggle-${code}`) as HTMLButtonElement
  const dialogText = (): string =>
    (document.body.querySelector('.p-dialog')?.textContent ?? '')
      .replace(/\s+/g, ' ')
      .trim()
  const viewItems = (): HTMLButtonElement =>
    Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      (b.textContent ?? '').includes('View affected payments')
    ) as HTMLButtonElement

  afterEach(() => {
    fixture?.destroy()
    document.body.querySelectorAll('.p-dialog-mask').forEach((n) => n.remove())
  })

  it('makes only rows with a count above zero buttons', async () => {
    await render()
    expect(toggles()).toHaveLength(3)
    expect(el().querySelectorAll('li')).toHaveLength(6)
    expect(toggle('taxMismatch')).toBeNull()
    expect(toggle('taxRateNot14').getAttribute('aria-expanded')).toBe('false')
  })

  it('expands the explanation with a click and collapses it again', async () => {
    await render()
    const b = toggle('taxRateNot14')
    b.click()
    await settle()
    expect(b.getAttribute('aria-expanded')).toBe('true')
    const panel = el().querySelector('#dq-panel-taxRateNot14') as HTMLElement
    expect(b.getAttribute('aria-controls')).toBe('dq-panel-taxRateNot14')
    const text = (panel.textContent ?? '').replace(/\s+/g, ' ')
    expect(text).toContain('What it means')
    expect(text).toContain('stored tax rate is not 14%')
    expect(text).toContain('Why it matters')
    expect(text).toContain('Revenue excluding VAT')
    expect(text).toContain('Only payments paid inside the selected period')
    expect(text).toContain('What to do')
    expect(text).toContain('Ask the backend team')
    b.click()
    await settle()
    expect(b.getAttribute('aria-expanded')).toBe('false')
    expect(el().querySelector('#dq-panel-taxRateNot14')).toBeNull()
  })

  it('uses the all-time scope note for an all-time check', async () => {
    await render()
    toggle('restaurantMissing').click()
    await settle()
    expect(el().textContent).toContain('All payments ever recorded')
  })

  it('opens one explanation at a time', async () => {
    await render()
    toggle('taxRateNot14').click()
    await settle()
    toggle('restaurantMissing').click()
    await settle()
    expect(el().querySelector('#dq-panel-taxRateNot14')).toBeNull()
    expect(el().querySelector('#dq-panel-restaurantMissing')).not.toBeNull()
  })

  it('is operable by keyboard: a native button, focusable, no tabindex hack', async () => {
    await render()
    const b = toggle('taxRateNot14')
    expect(b.tagName).toBe('BUTTON')
    expect(b.type).toBe('button')
    expect(b.tabIndex).toBe(0)
    b.focus()
    expect(document.activeElement).toBe(b)
    // Enter and Space on a native button fire a click.
    b.click()
    await settle()
    expect(b.getAttribute('aria-expanded')).toBe('true')
  })

  it('opens the dialog with the affected payments of the check and its period', async () => {
    await render()
    toggle('taxRateNot14').click()
    await settle()
    viewItems().click()
    await settle()
    expect(calls).toEqual([
      {
        code: 'taxRateNot14',
        query: {
          from: '2026-10-30',
          to: '2026-11-28',
          pageNumber: 1,
          pageSize: 10
        }
      }
    ])
    const text = dialogText()
    expect(text).toContain('Affected payments: Tax rate is not 14%')
    expect(text).toContain('abcdef12')
    expect(text).toContain('Pizza Hub')
    expect(text).toContain('57.00 EGP')
    expect(text).toContain('51.82 EGP')
    expect(text).toContain('5.18 EGP')
    expect(text).toContain('Paid')
    // 22:30 UTC on 3 Nov is 00:30 on 4 Nov in Cairo, Latin digits.
    expect(text).toContain('04/11/2026 00:30')
  })

  it('shows the neutral label for a missing restaurant and no detail column', async () => {
    await render(() => of(page([item({ restaurantName: null })])))
    toggle('restaurantMissing').click()
    await settle()
    viewItems().click()
    await settle()
    expect(dialogText()).toContain('Restaurant not found')
    expect(document.body.querySelectorAll('.p-dialog th')).toHaveLength(8)
  })

  it('adds the currency detail for the currency check and a no-paid-date label', async () => {
    await render(() =>
      of(
        page([
          item({ currency: '', paidAt: null }),
          item({ currency: 'USD', paymentId: 'zzzzzzzz-1' })
        ])
      )
    )
    toggle('nonEgpOrEmptyCurrency').click()
    await settle()
    viewItems().click()
    await settle()
    const text = dialogText()
    expect(document.body.querySelectorAll('.p-dialog th')).toHaveLength(9)
    expect(text).toContain('No currency')
    expect(text).toContain('USD')
    expect(text).toContain('No paid date')
  })

  it('renders text from the server as plain text, never as markup', async () => {
    await render(() =>
      of(page([item({ restaurantName: '<img src=x onerror=alert(1)>' })]))
    )
    toggle('taxRateNot14').click()
    await settle()
    viewItems().click()
    await settle()
    expect(document.body.querySelector('.p-dialog img')).toBeNull()
    expect(dialogText()).toContain('<img src=x onerror=alert(1)>')
  })

  it('shows the empty state in the dialog', async () => {
    await render(() => of(page([])))
    toggle('taxRateNot14').click()
    await settle()
    viewItems().click()
    await settle()
    expect(dialogText()).toContain('No affected payments were found')
    expect(document.body.querySelector('.p-dialog table')).toBeNull()
  })

  it('shows the error with Retry in the dialog only, and retries', async () => {
    let fail = true
    await render(() =>
      fail
        ? throwError(
            () =>
              new ApiError({
                status: 400,
                code: 'SuperAdmin.Revenue.InvalidCheckCode'
              })
          )
        : of(page([item()]))
    )
    toggle('taxRateNot14').click()
    await settle()
    viewItems().click()
    await settle()
    const alert = document.body.querySelector('.p-dialog [role="alert"]')
    expect(alert?.textContent).toContain('This data check is not known.')
    // The card itself keeps its own state: no error banner outside the dialog.
    expect(el().querySelector('.dq > [role="alert"]')).toBeNull()
    expect(toggles()).toHaveLength(3)
    fail = false
    const retry = alert?.querySelector('button') as HTMLButtonElement
    retry.click()
    await settle()
    expect(dialogText()).toContain('Pizza Hub')
    expect(document.body.querySelector('.p-dialog [role="alert"]')).toBeNull()
  })

  it('shows a loading state while the page is requested', async () => {
    await render(() => new Observable<DataQualityItemsPage>())
    toggle('taxRateNot14').click()
    await settle()
    viewItems().click()
    await settle()
    expect(
      document.body.querySelector('.p-dialog [role="status"]')
    ).not.toBeNull()
  })

  it('pages the dialog: the next page requests page number 2', async () => {
    await render((_c, q) =>
      of({
        items: [item({ paymentId: `p${q.pageNumber}-aaaaaaaa` })],
        pageNumber: q.pageNumber,
        pageSize: q.pageSize,
        totalCount: 25
      })
    )
    toggle('taxRateNot14').click()
    await settle()
    viewItems().click()
    await settle()
    const next = document.body.querySelector(
      '.p-dialog .p-paginator-next'
    ) as HTMLButtonElement
    next.click()
    await settle()
    expect(calls.map((c) => c.query.pageNumber)).toEqual([1, 2])
    expect(dialogText()).toContain('p2-aaaaa')
  })

  it('closes with the Close button and loads nothing more', async () => {
    await render()
    toggle('taxRateNot14').click()
    await settle()
    viewItems().click()
    await settle()
    const close = Array.from(
      document.body.querySelectorAll<HTMLButtonElement>('.p-dialog button')
    ).find((b) => (b.textContent ?? '').trim() === 'Close')
    close?.click()
    await settle()
    expect(document.body.querySelector('.p-dialog')).toBeNull()
    expect(calls).toHaveLength(1)
  })
})
