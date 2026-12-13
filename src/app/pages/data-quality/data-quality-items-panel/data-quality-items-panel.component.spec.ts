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
  DataQualityEntity,
  DataQualityItemsPage,
  DataQualityItemsQuery
} from '../data-quality-api.types'
import { item, itemsPage } from '../testing/data-quality-fixtures'
import { DataQualityItemsPanelComponent } from './data-quality-items-panel.component'

describe('DataQualityItemsPanelComponent', () => {
  let fixture: ComponentFixture<DataQualityItemsPanelComponent>
  let calls: { code: DataQualityCode; query: DataQualityItemsQuery }[]
  const el = (): HTMLElement => fixture.nativeElement
  const headers = (): string[] =>
    Array.from(el().querySelectorAll('thead th')).map((h) =>
      (h.textContent ?? '').trim()
    )
  const cells = (row = 0): string[] =>
    Array.from(
      el().querySelectorAll('tbody tr')[row].querySelectorAll('td')
    ).map((c) => (c.textContent ?? '').replace(/\s+/g, ' ').trim())

  async function settle(): Promise<void> {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  async function render(
    code: DataQualityCode = 'restaurantMissing',
    entity: DataQualityEntity = 'payment',
    itemsFn: (
      code: DataQualityCode,
      q: DataQualityItemsQuery
    ) => Observable<DataQualityItemsPage> = () => of(itemsPage([item()]))
  ): Promise<void> {
    calls = []
    const api = {
      getDataQualityItems: (c: DataQualityCode, q: DataQualityItemsQuery) => {
        calls.push({ code: c, query: q })
        return itemsFn(c, q)
      }
    } as unknown as DataQualityApi
    TestBed.configureTestingModule({
      imports: [
        DataQualityItemsPanelComponent,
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
    fixture = TestBed.createComponent(DataQualityItemsPanelComponent)
    fixture.componentRef.setInput('code', code)
    fixture.componentRef.setInput('entity', entity)
    fixture.componentRef.setInput('from', '2026-10-30')
    fixture.componentRef.setInput('to', '2026-11-28')
    fixture.componentRef.setInput('currency', 'EGP')
    await settle()
  }

  afterEach(() => fixture?.destroy())

  it('loads page 1 with size 10 and the report range, and titles "<check> - <n> rows"', async () => {
    await render('restaurantMissing', 'payment', () =>
      of(itemsPage([item()], 2))
    )
    expect(calls).toEqual([
      {
        code: 'restaurantMissing',
        query: {
          from: '2026-10-30',
          to: '2026-11-28',
          pageNumber: 1,
          pageSize: 10
        }
      }
    ])
    expect(
      el().querySelector('h3')?.textContent?.replace(/\s+/g, ' ').trim()
    ).toBe('Restaurant not found - 2 rows')
  })

  it('the title is plural-aware in English', async () => {
    await render('restaurantMissing', 'payment', () =>
      of(itemsPage([item()], 1))
    )
    expect(
      el().querySelector('h3')?.textContent?.replace(/\s+/g, ' ').trim()
    ).toBe('Restaurant not found - 1 row')
  })

  it('the title uses the Arabic plural forms', async () => {
    const title = (n: number) => {
      const forms = (
        ar as unknown as {
          DATA_QUALITY: { items: { title: Record<string, string> } }
        }
      ).DATA_QUALITY.items.title
      const f = new Intl.PluralRules('ar').select(n)
      return forms[f === 'one' || f === 'two' || f === 'few' ? f : 'other']
    }
    expect(title(1)).toContain('صف واحد')
    expect(title(2)).toContain('صفان')
    expect(title(5)).toContain('صفوف')
    expect(title(15)).toContain('صفًا')
  })

  it('payment columns and cells', async () => {
    await render('restaurantMissing', 'payment', () =>
      of(
        itemsPage([
          item({
            restaurantName: null,
            paidAt: null,
            currency: 'USD',
            status: 'Pending'
          })
        ])
      )
    )
    expect(headers()).toEqual([
      'Restaurant',
      'Amount',
      'Subtotal',
      'Tax',
      'Currency',
      'Invoice id',
      'Status',
      'Paid on',
      'Created on'
    ])
    const c = cells()
    expect(c[0]).toBe('Restaurant not found')
    expect(c[1]).toBe('57.00 USD')
    expect(c[4]).toBe('USD')
    expect(c[5]).toBe('inv-1234')
    expect(el().querySelector('[title="inv-12345678-xyz"]')).not.toBeNull()
    expect(c[6]).toBe('Pending')
    expect(c[7]).toBe('No paid date')
    expect(c[8]).toMatch(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/)
  })

  it('session columns: Unknown rail when null, linked amount or a dash', async () => {
    await render('pendingTooLong', 'session', () =>
      of(
        itemsPage([
          item({
            entity: 'session',
            paymentId: null,
            sessionId: 's1',
            pendingSince: '2026-11-01T10:00:00Z',
            rail: null,
            status: 'Created',
            amount: 0
          }),
          item({
            entity: 'session',
            sessionId: 's2',
            pendingSince: '2026-11-02T10:00:00Z',
            rail: 'Card',
            status: 'Pending',
            amount: 114
          })
        ])
      )
    )
    expect(headers()).toEqual([
      'Restaurant',
      'Pending since',
      'Status',
      'Payment method',
      'Linked payment amount'
    ])
    expect(cells(0)[3]).toBe('Unknown')
    expect(cells(0)[2]).toBe('Created')
    expect(cells(0)[4]).toBe('Not available')
    expect(cells(1)[3]).toBe('Card')
    expect(cells(1)[4]).toBe('114.00 EGP')
  })

  it('add-on purchase columns', async () => {
    await render('addonPurchaseStuck', 'addonPurchase', () =>
      of(
        itemsPage([
          item({
            entity: 'addonPurchase',
            purchaseId: 'p1',
            kind: 'Branch',
            count: 2,
            planName: 'Pro',
            expiresAt: '2026-11-01T10:00:00Z',
            status: 'Failed',
            amount: 228
          })
        ])
      )
    )
    expect(headers()).toEqual([
      'Restaurant',
      'Add-on kind',
      'Count',
      'Plan',
      'Expires at',
      'Status',
      'Linked payment amount'
    ])
    const c = cells()
    expect(c.slice(1, 4)).toEqual(['Branch', '2', 'Pro'])
    expect(c[5]).toBe('Failed')
    expect(c[6]).toBe('228.00 EGP')
  })

  it('pages on the server, offers 10/25/50 and keeps the size within 50', async () => {
    await render('restaurantMissing', 'payment', (_c, q) =>
      of({ ...itemsPage([item()], 120), pageNumber: q.pageNumber })
    )
    const paginator = fixture.debugElement.nativeElement.querySelector(
      'app-paginator'
    ) as HTMLElement
    expect(paginator).not.toBeNull()
    const comp = fixture.componentInstance as unknown as {
      pageNumber: { set(n: number): void }
      pageSize: { set(n: number): void }
    }
    comp.pageNumber.set(3)
    await settle()
    expect(calls.at(-1)?.query).toMatchObject({ pageNumber: 3, pageSize: 10 })
    comp.pageSize.set(25)
    await settle()
    expect(calls.at(-1)?.query.pageSize).toBe(25)
    expect(Math.max(...calls.map((c) => c.query.pageSize))).toBeLessThanOrEqual(
      50
    )
    expect(
      (fixture.componentInstance as unknown as { pageSizes: number[] })
        .pageSizes
    ).toEqual([10, 25, 50])
  })

  it('shows the empty state', async () => {
    await render('restaurantMissing', 'payment', () => of(itemsPage([])))
    expect(el().textContent).toContain('No affected rows were found')
    expect(el().querySelector('table')).toBeNull()
  })

  it('shows its own error with Retry', async () => {
    let fail = true
    await render('restaurantMissing', 'payment', () =>
      fail
        ? throwError(() => new ApiError({ status: 500, code: 'Server' }))
        : of(itemsPage([item()]))
    )
    expect(el().querySelector('[role="alert"]')).not.toBeNull()
    fail = false
    el().querySelector<HTMLButtonElement>('[role="alert"] button')!.click()
    await settle()
    expect(calls).toHaveLength(2)
    expect(el().querySelector('table')).not.toBeNull()
  })

  it('Close emits closed', async () => {
    await render()
    let closed = 0
    fixture.componentInstance.closed.subscribe(() => closed++)
    const close = Array.from(el().querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Close')
    )!
    close.click()
    expect(closed).toBe(1)
  })

  it('another check starts again on page 1 and drops the old columns', async () => {
    await render('restaurantMissing', 'payment', (c) =>
      of(
        itemsPage(
          c === 'pendingTooLong'
            ? [item({ entity: 'session', sessionId: 's1' })]
            : [item()],
          30
        )
      )
    )
    ;(
      fixture.componentInstance as unknown as {
        pageNumber: { set(n: number): void }
      }
    ).pageNumber.set(2)
    await settle()
    fixture.componentRef.setInput('code', 'pendingTooLong')
    fixture.componentRef.setInput('entity', 'session')
    await settle()
    expect(calls.at(-1)).toMatchObject({
      code: 'pendingTooLong',
      query: { pageNumber: 1, pageSize: 10 }
    })
    expect(headers()).toContain('Pending since')
  })

  it('an empty page beyond the last one shows a message and a way back to page 1', async () => {
    await render('restaurantMissing', 'payment', (_c, q) =>
      of(
        q.pageNumber === 1
          ? itemsPage([item()], 30)
          : { ...itemsPage([], 30), pageNumber: q.pageNumber }
      )
    )
    ;(
      fixture.componentInstance as unknown as {
        pageNumber: { set(n: number): void }
      }
    ).pageNumber.set(5)
    await settle()
    expect(el().querySelector('tbody')).toBeNull()
    expect(el().textContent).toContain('There are no rows on this page')
    expect(el().querySelector('app-paginator')).not.toBeNull()
    const back = Array.from(el().querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Back to the first page')
    )!
    back.click()
    await settle()
    expect(calls.at(-1)?.query.pageNumber).toBe(1)
    expect(el().querySelector('tbody tr')).not.toBeNull()
  })

  it('the rows region is named by the panel title', async () => {
    await render()
    const region = el().querySelector('[role="region"]')!
    expect(region.getAttribute('aria-labelledby')).toBe('dq-items-title')
    expect(el().querySelector('#dq-items-title')).not.toBeNull()
  })

  it('renders Not available for every empty nullable cell of sessions and purchases', async () => {
    await render('pendingTooLong', 'session', () =>
      of(
        itemsPage([
          item({
            entity: 'session',
            sessionId: 's1',
            paymentId: null,
            pendingSince: null,
            rail: null
          })
        ])
      )
    )
    expect(cells()).toEqual([
      'Pizza Hub',
      'Not available',
      'Paid',
      'Unknown',
      'Not available'
    ])
    TestBed.resetTestingModule()
    fixture.destroy()
    await render('addonPurchaseStuck', 'addonPurchase', () =>
      of(
        itemsPage([
          item({
            entity: 'addonPurchase',
            purchaseId: 'p1',
            paymentId: null,
            kind: null,
            count: null,
            planName: null,
            expiresAt: null
          })
        ])
      )
    )
    expect(cells()).toEqual([
      'Pizza Hub',
      'Not available',
      'Not available',
      'Not available',
      'Not available',
      'Paid',
      'Not available'
    ])
  })

  it('translates known rails and shows an unknown rail as it is', async () => {
    await render('pendingTooLong', 'session', () =>
      of(
        itemsPage([
          item({ entity: 'session', pendingSince: null, rail: 'Fawry' }),
          item({ entity: 'session', pendingSince: null, rail: 'Vodafone' })
        ])
      )
    )
    expect(cells(0)[3]).toBe('Fawry')
    expect(cells(1)[3]).toBe('Vodafone')
  })

  it('a null amount shows Not available, never a blank', async () => {
    await render('restaurantMissing', 'payment', () =>
      of(itemsPage([item({ amount: null as never, tax: null as never })]))
    )
    const row = cells()
    expect(row[1]).toBe('Not available')
    expect(row[3]).toBe('Not available')
    expect(row[2]).toBe('50.00 EGP')
  })
})
