import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { Observable, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { addDays, todayInCairo } from '@core/time/cairo-time'
import ar from '../../../assets/i18n/ar.json'
import en from '../../../assets/i18n/en.json'
import { DATA_QUALITY_API } from './data-quality-api'
import { DataQualityApi, RevenueDataQuality } from './data-quality-api.types'
import { DataQualityPageComponent } from './data-quality.page'
import { DataQualityStore } from './data-quality.store'
import { itemsPage, item, report } from './testing/data-quality-fixtures'

describe('DataQualityPageComponent', () => {
  let fixture: ComponentFixture<DataQualityPageComponent>
  let calls: { from: string; to: string }[]
  let itemCalls: string[]
  let itemsFail = false
  const el = (): HTMLElement => fixture.nativeElement
  const text = (): string => (el().textContent ?? '').replace(/\s+/g, ' ')

  async function settle(): Promise<void> {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  async function render(
    getDataQuality: DataQualityApi['getDataQuality'] = () =>
      of(report({ restaurantMissing: 2, pendingTooLong: 1, taxMismatch: 3 })),
    lang: 'en' | 'ar' = 'en'
  ): Promise<void> {
    calls = []
    itemCalls = []
    itemsFail = false
    const api: DataQualityApi = {
      getDataQuality: (q) => {
        calls.push(q)
        return getDataQuality(q)
      },
      getDataQualityItems: (code) => {
        itemCalls.push(code)
        return itemsFail
          ? throwError(() => new ApiError({ status: 500, code: 'Server' }))
          : of(itemsPage([item()], 2))
      }
    }
    TestBed.configureTestingModule({
      imports: [
        DataQualityPageComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: lang }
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

  it('renders the title, the as-of line in Cairo and a Refresh button, with no period selector', async () => {
    await render()
    expect(el().querySelector('h1')?.textContent?.trim()).toBe('Data quality')
    // 2026-11-28T10:30:00Z is 12:30 in Cairo (UTC+2)
    expect(text()).toContain('As of 28/11/2026 12:30')
    expect(
      Array.from(el().querySelectorAll('button')).some((b) =>
        b.textContent?.includes('Refresh')
      )
    ).toBe(true)
    expect(el().querySelector('app-period-filter')).toBeNull()
    expect(el().querySelector('h2')?.textContent).not.toBe('Data quality')
  })

  it('renders in Arabic', async () => {
    await render(undefined, 'ar')
    expect(el().querySelector('h1')?.textContent?.trim()).toBe('جودة البيانات')
    expect(text()).toContain('حتى 28/11/2026 12:30')
  })

  it('sends the fixed last 30 days to the API, once', async () => {
    await render()
    const today = todayInCairo()
    expect(calls).toEqual([{ from: addDays(today, -29), to: today }])
  })

  it('shows the visible checks only and never calls the Items endpoint of a hidden one', async () => {
    await render()
    expect(text()).toContain('Checks with issues 2 of 5')
    expect(text()).not.toContain('Amounts that do not add up')
    expect(el().querySelectorAll('p-table')).toHaveLength(2)
    expect(itemCalls).toEqual([])
  })

  it('an items error stays in the rows panel and does not break the summary', async () => {
    await render()
    itemsFail = true
    el().querySelector<HTMLButtonElement>('.dq__action button')!.click()
    await settle()
    const panel = el().querySelector('app-data-quality-items-panel')!
    expect(panel.querySelector('[role="alert"]')).not.toBeNull()
    expect(text()).toContain('Checks with issues 2 of 5')
    expect(el().querySelectorAll('p-table').length).toBeGreaterThanOrEqual(2)
  })

  it('has a "?" button next to Refresh that opens the About dialog and returns focus on Esc', async () => {
    await render()
    const help = el().querySelector<HTMLButtonElement>('.dqp__help')!
    expect(help.getAttribute('aria-label')).toBe('About this page')
    help.click()
    await settle()
    const dialog = document.querySelector('[role="dialog"]')!
    const body = dialog.textContent ?? ''
    expect(dialog.getAttribute('aria-labelledby')).toBeTruthy()
    for (const t of [
      'About this page',
      'Critical',
      'Warning',
      'OK',
      'View rows',
      'last 30 days'
    ]) {
      expect(body).toContain(t)
    }
    expect(body).not.toContain('Info')
    dialog.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    )
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await settle()
    await new Promise((r) => setTimeout(r))
    await settle()
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(document.activeElement).toBe(help)
  })

  it('Refresh reloads everything and closes the open rows panel', async () => {
    await render()
    const view = Array.from(
      el().querySelectorAll<HTMLButtonElement>('tbody button')
    ).find((b) => b.textContent?.includes('View rows'))!
    view.click()
    await settle()
    expect(itemCalls).toEqual(['restaurantMissing'])
    expect(el().querySelector('app-data-quality-items-panel')).not.toBeNull()
    Array.from(el().querySelectorAll('button'))
      .find((b) => b.textContent?.includes('Refresh'))!
      .click()
    await settle()
    expect(calls).toHaveLength(2)
    expect(el().querySelector('app-data-quality-items-panel')).toBeNull()
  })

  it('shows the all-clear state when every visible check is 0', async () => {
    await render(() => of(report({ taxMismatch: 4 })))
    expect(text()).toContain('All checks passed')
  })

  it('a failure shows its own error and Retry, and Retry reloads', async () => {
    let fail = true
    await render((): Observable<RevenueDataQuality> =>
      fail
        ? throwError(() => new ApiError({ status: 500, code: 'Server' }))
        : of(report())
    )
    expect(el().querySelector('[role="alert"]')).not.toBeNull()
    const retry = el().querySelector(
      '[role="alert"] button'
    ) as HTMLButtonElement
    fail = false
    retry.click()
    await settle()
    expect(calls).toHaveLength(2)
    expect(text()).toContain('All checks passed')
  })
})
