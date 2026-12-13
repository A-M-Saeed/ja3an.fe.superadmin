import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { Observable, of } from 'rxjs'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { DATA_QUALITY_API } from '../data-quality-api'
import {
  DataQualityApi,
  DataQualityCode,
  DataQualityItemsPage,
  DataQualityItemsQuery,
  RevenueDataQuality
} from '../data-quality-api.types'
import { itemsPage, item, report } from '../testing/data-quality-fixtures'
import { DataQualityCardComponent } from './data-quality-card.component'

describe('DataQualityCardComponent', () => {
  let fixture: ComponentFixture<DataQualityCardComponent>
  let lang: 'en' | 'ar' = 'en'
  let calls: { code: DataQualityCode; query: DataQualityItemsQuery }[]
  const el = (): HTMLElement => fixture.nativeElement
  const text = (): string => (el().textContent ?? '').replace(/\s+/g, ' ')
  const tables = (): HTMLElement[] =>
    Array.from(el().querySelectorAll('.dq__section'))
  const rowOf = (name: string): HTMLElement =>
    Array.from(
      el().querySelectorAll<HTMLElement>('.dq__section tbody tr')
    ).find((r) => (r.textContent ?? '').includes(name))!
  const tiles = (): string[] =>
    Array.from(el().querySelectorAll('app-stat-tile')).map((t) =>
      (t.textContent ?? '').replace(/\s+/g, ' ').trim()
    )

  async function settle(): Promise<void> {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  async function render(
    data: RevenueDataQuality | null = report(),
    itemsFn: (
      code: DataQualityCode,
      q: DataQualityItemsQuery
    ) => Observable<DataQualityItemsPage> = () => of(itemsPage([item()])),
    status: 'ready' | 'loading' | 'error' = 'ready'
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
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: lang }
        })
      ],
      providers: [
        provideNoopAnimations(),
        { provide: DATA_QUALITY_API, useValue: api }
      ]
    })
    fixture = TestBed.createComponent(DataQualityCardComponent)
    fixture.componentRef.setInput('report', data)
    fixture.componentRef.setInput('status', status)
    await settle()
  }

  afterEach(() => {
    fixture?.destroy()
    lang = 'en'
  })

  it('shows two tables: Financial & integrity and Operations', async () => {
    await render()
    expect(tables()).toHaveLength(2)
    expect(
      Array.from(el().querySelectorAll('h2')).map((h) => h.textContent?.trim())
    ).toEqual(['Financial & integrity', 'Operations'])
    expect(el().querySelector('h3')).toBeNull()
    expect(text()).not.toContain('Add-on purchases Add-on')
  })

  it('names each table region by its heading', async () => {
    await render()
    for (const t of tables()) {
      const id = t.getAttribute('aria-labelledby')!
      expect(el().querySelector(`#${id}`)?.tagName).toBe('H2')
    }
  })

  it('lists only the nine visible checks, in the backend order, per table', async () => {
    await render()
    const names = (i: number): string[] =>
      Array.from(tables()[i].querySelectorAll('tbody .dq__name')).map((n) =>
        (n.textContent ?? '').trim()
      )
    expect(names(0)).toEqual([
      'Restaurant not found',
      'Paid with no payment date',
      'Duplicate invoice rows',
      'Paid sessions without a payment'
    ])
    expect(names(1)).toEqual([
      'Payment sessions stuck',
      'Add-on purchases stuck',
      'Billing notifications failed',
      'Scheduled changes not applied',
      'Cancellations stuck'
    ])
    expect(text()).not.toContain('Amounts that do not add up')
    expect(text()).not.toContain('Tax rate is not 14%')
    expect(text()).not.toContain('Currency is not EGP')
  })

  it('shows a type chip as text next to every check name', async () => {
    await render()
    const chips = (i: number): string[] =>
      Array.from(tables()[i].querySelectorAll('tbody .dq-chip')).map((n) =>
        (n.textContent ?? '').trim()
      )
    expect(chips(0)).toEqual([
      'Payment',
      'Payment',
      'Payment',
      'Payment session'
    ])
    expect(chips(1)).toEqual([
      'Payment session',
      'Add-on purchase',
      'Billing notification',
      'Scheduled change',
      'Cancellation'
    ])
  })

  it('shows the chip texts in Arabic', async () => {
    lang = 'ar'
    await render()
    const chips = Array.from(el().querySelectorAll('.dq-chip')).map((n) =>
      (n.textContent ?? '').trim()
    )
    expect(chips.slice(2)).toEqual([
      'دفعة',
      'جلسة دفع',
      'جلسة دفع',
      'شراء إضافة',
      'إشعار فوترة',
      'تغيير مجدول',
      'إلغاء'
    ])
  })

  it('reads "4 of 9" in English and "4 من 9" in Arabic, not forced left-to-right', async () => {
    const data = report({
      restaurantMissing: 2,
      duplicateInvoiceRows: 2,
      pendingTooLong: 2,
      addonPurchaseStuck: 2
    })
    await render(data)
    const bdi = (): HTMLElement =>
      el().querySelector<HTMLElement>('app-stat-tile .tile__value bdi')!
    expect(bdi().textContent?.trim()).toBe('4 of 9')
    expect(bdi().getAttribute('dir')).toBe('auto')
    fixture.destroy()
    TestBed.resetTestingModule()
    lang = 'ar'
    await render(data)
    expect(bdi().textContent?.trim()).toBe('4 من 9')
    expect(bdi().getAttribute('dir')).toBe('auto')
    // the plain numbers of the other cards stay left-to-right
    const others = Array.from(
      el().querySelectorAll('app-stat-tile .tile__value bdi')
    ).slice(1)
    expect(others.every((b) => b.getAttribute('dir') === 'ltr')).toBe(true)
  })

  it('every check has a "?" button with a name that includes the check, a tooltip text and no per-row dialog', async () => {
    await render()
    const buttons = el().querySelectorAll<HTMLButtonElement>('.dq__help')
    expect(buttons).toHaveLength(9)
    expect(buttons[0].getAttribute('aria-label')).toBe(
      'Explain: Restaurant not found'
    )
    expect(buttons[4].getAttribute('aria-label')).toBe(
      'Explain: Payment sessions stuck'
    )
    expect(buttons[8].getAttribute('aria-label')).toBe(
      'Explain: Cancellations stuck'
    )
    expect(
      el().querySelectorAll('app-data-quality-check-info-dialog')
    ).toHaveLength(1)
  })

  it('clicking "?" opens the explanation modal; Close dismisses it and focus returns to the button', async () => {
    await render()
    const button = el().querySelectorAll<HTMLButtonElement>('.dq__help')[4]
    button.click()
    await settle()
    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog).not.toBeNull()
    const labelledBy = dialog.getAttribute('aria-labelledby')!
    expect(document.getElementById(labelledBy)?.textContent?.trim()).toBe(
      'Payment sessions stuck'
    )
    const body = dialog.textContent ?? ''
    for (const h of [
      'What it is',
      'What it measures',
      'Why it matters',
      'What to do',
      'Severity',
      'Scope',
      'Type'
    ]) {
      expect(body).toContain(h)
    }
    expect(body).toContain('All time')
    expect(body).toContain('Payment session')
    expect(body).toContain('more than 2 hours')
    document.querySelector<HTMLButtonElement>('.p-dialog-close-button')!.click()
    await settle()
    await new Promise((r) => setTimeout(r))
    await settle()
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(document.activeElement).toBe(button)
  })

  it('every visible check has its four explanation texts in both languages', async () => {
    const codes = [
      'restaurantMissing',
      'paidWithoutPaidAt',
      'duplicateInvoiceRows',
      'pendingTooLong',
      'addonPurchaseStuck',
      'paidSessionWithoutPayment',
      'webhookEventFailed',
      'scheduledChangeNotApplied',
      'cancellationStuck'
    ]
    for (const lang of [en, ar] as const) {
      for (const c of codes) {
        const entry = (
          lang.DATA_QUALITY.checks as unknown as Record<
            string,
            { tip: string; info: Record<string, string> }
          >
        )[c]
        for (const k of ['what', 'measures', 'why', 'action'])
          expect(entry.info[k]).toBeTruthy()
        expect(entry.tip).toBeTruthy()
      }
    }
  })

  it('never renders or counts hidden checks, even with issues', async () => {
    await render(
      report({ taxMismatch: 5, taxRateNot14: 5, nonEgpOrEmptyCurrency: 5 })
    )
    expect(el().querySelectorAll('tbody tr')).toHaveLength(9)
    expect(el().querySelectorAll('.dq__action button')).toHaveLength(0)
    expect(text()).toContain('All checks passed')
    expect(tiles()).toEqual([
      'Checks with issues 0 of 9',
      'Critical 0',
      'Warnings 0'
    ])
  })

  it('shows the three summary cards (no amount at stake) for the visible checks only', async () => {
    await render(
      report({
        restaurantMissing: 2,
        duplicateInvoiceRows: 2,
        pendingTooLong: 2,
        addonPurchaseStuck: 2,
        cancellationStuck: 1,
        taxMismatch: 9
      })
    )
    expect(tiles()).toEqual([
      'Checks with issues 5 of 9',
      'Critical 3',
      'Warnings 2'
    ])
    expect(text()).not.toContain('Amount at stake')
    expect(text()).not.toContain('All checks passed')
  })

  it('a flagged check shows severity with icon and text, count, amount and View rows', async () => {
    await render(report({ restaurantMissing: 2 }))
    const row = rowOf('Restaurant not found')
    const sev = row.querySelector('.dq-sev')!
    expect(sev.textContent).toContain('Critical')
    expect(sev.querySelector('i.pi')).not.toBeNull()
    expect(row.textContent).toContain('2')
    expect(row.textContent).toContain('20.00 EGP')
    expect(row.querySelector('.dq__action button')?.textContent).toContain(
      'View rows'
    )
  })

  it('a check with count 0 shows OK with a check icon and no button; its table still shows', async () => {
    await render(report({ restaurantMissing: 2 }))
    const row = rowOf('Paid with no payment date')
    const sev = row.querySelector('.dq-sev')!
    expect(sev.textContent).toContain('OK')
    expect(sev.querySelector('i.pi-check-circle')).not.toBeNull()
    expect(row.querySelector('.dq__action button')).toBeNull()
    // a table whose checks are all 0 is still displayed
    expect(tables()).toHaveLength(2)
    expect(tables()[1].querySelector('.dq__action button')).toBeNull()
    expect(tables()[1].textContent).toContain('OK')
  })

  it('the all-clear state shows when every visible check is 0', async () => {
    await render(report())
    expect(text()).toContain('All checks passed')
  })

  it('View rows opens one inline panel below the tables and replaces it on another check', async () => {
    await render(report({ restaurantMissing: 2, pendingTooLong: 1 }))
    expect(el().querySelector('app-data-quality-items-panel')).toBeNull()
    rowOf('Restaurant not found')
      .querySelector<HTMLButtonElement>('.dq__action button')!
      .click()
    await settle()
    expect(calls.map((c) => c.code)).toEqual(['restaurantMissing'])
    const panel = el().querySelector('app-data-quality-items-panel')!
    expect(panel.compareDocumentPosition(tables()[1])).toBe(
      Node.DOCUMENT_POSITION_PRECEDING
    )
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    rowOf('Payment sessions stuck')
      .querySelector<HTMLButtonElement>('.dq__action button')!
      .click()
    await settle()
    expect(el().querySelectorAll('app-data-quality-items-panel')).toHaveLength(
      1
    )
    expect(calls.at(-1)?.code).toBe('pendingTooLong')
    expect(
      el().querySelector('app-data-quality-items-panel')?.textContent
    ).toContain('Payment sessions stuck')
  })

  it('Close removes the panel', async () => {
    await render(report({ restaurantMissing: 2 }))
    rowOf('Restaurant not found')
      .querySelector<HTMLButtonElement>('.dq__action button')!
      .click()
    await settle()
    const close = Array.from(
      el().querySelectorAll<HTMLButtonElement>(
        'app-data-quality-items-panel button'
      )
    ).find((b) => b.textContent?.includes('Close'))!
    close.click()
    await settle()
    expect(el().querySelector('app-data-quality-items-panel')).toBeNull()
  })

  it('reloading the data closes the panel', async () => {
    await render(report({ restaurantMissing: 2 }))
    rowOf('Restaurant not found')
      .querySelector<HTMLButtonElement>('.dq__action button')!
      .click()
    await settle()
    expect(el().querySelector('app-data-quality-items-panel')).not.toBeNull()
    fixture.componentRef.setInput('status', 'loading')
    await settle()
    expect(el().querySelector('app-data-quality-items-panel')).toBeNull()
  })

  it('shows its error with Retry and emits retry', async () => {
    await render(null, undefined, 'error')
    fixture.componentRef.setInput('errorCode', 'Server')
    await settle()
    expect(el().querySelector('[role="alert"]')).not.toBeNull()
    let retried = 0
    fixture.componentInstance.retry.subscribe(() => retried++)
    el().querySelector<HTMLButtonElement>('button')!.click()
    expect(retried).toBe(1)
  })

  it('shows a skeleton on the first load', async () => {
    await render(null, undefined, 'loading')
    expect(el().querySelector('p-skeleton, .p-skeleton')).not.toBeNull()
    expect(tables()).toHaveLength(0)
  })
})
