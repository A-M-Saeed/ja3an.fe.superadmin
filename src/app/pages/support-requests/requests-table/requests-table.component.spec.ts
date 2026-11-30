import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { ServerClock } from '@core/time/server-clock.service'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { HOUR_MS, VALIDITY_MS } from '../grant-rules'
import type { GrantListItem } from '../support-requests-api.types'
import { RequestsTableComponent } from './requests-table.component'

const NOW = Date.parse('2026-06-10T12:00:00Z')
const clockNow = signal(NOW)

const grant = (
  id: string,
  ageHours: number,
  over: Partial<GrantListItem> = {}
): GrantListItem => {
  const created = NOW - ageHours * HOUR_MS
  return {
    id,
    number: 1,
    message: 'Please change the logo',
    createdAt: new Date(created).toISOString(),
    expiresAt: new Date(created + VALIDITY_MS).toISOString(),
    status: 'New',
    isUrgent: false,
    holder: null,
    version: 1,
    restaurantId: 'r1',
    restaurantNameAr: 'النيل',
    restaurantNameEn: 'Nile',
    ...over
  }
}

describe('RequestsTableComponent', () => {
  let fixture: ComponentFixture<RequestsTableComponent>
  const el = (): HTMLElement => fixture.nativeElement
  const trs = (): HTMLElement[] =>
    Array.from(el().querySelectorAll<HTMLElement>('tbody tr'))

  async function render(inputs: Record<string, unknown>): Promise<void> {
    for (const [k, v] of Object.entries(inputs)) {
      fixture.componentRef.setInput(k, v)
    }
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  beforeEach(async () => {
    clockNow.set(NOW)
    await TestBed.configureTestingModule({
      imports: [
        RequestsTableComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        provideNoopAnimations(),
        { provide: ServerClock, useValue: { now: clockNow } }
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(RequestsTableComponent)
  })

  it('renders the columns, restaurant, date and time remaining', async () => {
    await render({ rows: [grant('g1', 10)], status: 'ready' })
    const headers = Array.from(el().querySelectorAll('th')).map((n) =>
      n.textContent?.trim()
    )
    expect(headers).toEqual([
      'Restaurant',
      'Type',
      'Message',
      'Sent at',
      'Time remaining',
      'Status'
    ])
    const text = trs()[0].textContent ?? ''
    expect(text).toContain('Nile')
    expect(text).toContain('Please change the logo')
    expect(text).toContain('6 days left')
    expect(text).toMatch(/\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/)
  })

  it.each([
    ['suggestion', 'Suggestion'],
    ['complaint', 'Complaint'],
    ['support', 'Support']
  ])('shows the %s tag', async (type, label) => {
    await render({
      rows: [grant('t', 10, { complainType: type })],
      status: 'ready'
    })
    expect(el().querySelector('.rt__tag')?.textContent?.trim()).toBe(label)
  })

  it.each([
    ['unknown value', { complainType: 'refund-please' }],
    ['missing', {}],
    ['null', { complainType: null }]
  ])('shows the neutral label for %s, never raw text', async (_n, over) => {
    await render({ rows: [grant('t', 10, over)], status: 'ready' })
    const text = trs()[0].textContent ?? ''
    expect(el().querySelector('.rt__tag')?.textContent?.trim()).toBe('Other')
    expect(text).not.toContain('refund-please')
  })

  it('always shows a status text and marks urgent rows red with Expiring soon', async () => {
    await render({
      rows: [grant('u', 150), grant('n', 1), grant('e', 200)],
      status: 'ready'
    })
    const [urgent, normal, expired] = trs()
    expect(urgent.textContent).toContain('Expiring soon')
    expect(urgent.classList).toContain('rt__row--urgent')
    expect(normal.textContent).toContain('New')
    expect(normal.classList).not.toContain('rt__row--urgent')
    expect(expired.textContent).toContain('Expired')
    expect(expired.classList).toContain('rt__row--expired')
  })

  it('shows Done without urgency', async () => {
    await render({
      rows: [grant('d', 150, { status: 'Done' })],
      status: 'ready'
    })
    expect(trs()[0].textContent).toContain('Done')
    expect(trs()[0].classList).not.toContain('rt__row--urgent')
  })

  it('renders the message as plain text, never HTML', async () => {
    await render({
      rows: [grant('g1', 1, { message: '<b>x</b>' })],
      status: 'ready'
    })
    expect(el().querySelector('.rt__text b')).toBeNull()
    expect(el().querySelector('.rt__text')?.textContent).toBe('<b>x</b>')
    expect(el().querySelector('.rt__text')?.getAttribute('title')).toBe(
      '<b>x</b>'
    )
  })

  it('emits rowOpen on click and on Enter', async () => {
    await render({ rows: [grant('g1', 1)], status: 'ready' })
    const opened: string[] = []
    fixture.componentInstance.rowOpen.subscribe((id) => opened.push(id))
    trs()[0].click()
    trs()[0].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    )
    expect(opened).toEqual(['g1', 'g1'])
    expect(trs()[0].getAttribute('tabindex')).toBe('0')
  })

  it('updates the time remaining when the server clock ticks', async () => {
    await render({ rows: [grant('g1', 1)], status: 'ready' })
    expect(trs()[0].textContent).toContain('6 days left')
    clockNow.set(NOW + 6 * 24 * HOUR_MS)
    await render({})
    expect(trs()[0].textContent).toContain('hours left')
  })

  it('marks the highlighted row', async () => {
    await render({
      rows: [grant('g1', 1), grant('g2', 2)],
      highlightId: 'g2',
      status: 'ready'
    })
    expect(trs()[1].classList).toContain('rt__row--highlight')
    expect(trs()[1].getAttribute('aria-current')).toBe('true')
    expect(trs()[0].getAttribute('aria-current')).toBeNull()
    // The row keeps its own name; the highlight is announced as hidden text.
    expect(trs()[1].hasAttribute('aria-label')).toBe(false)
    expect(
      trs()[1].querySelector('.sa-visually-hidden')?.textContent
    ).toContain('Opened from a notification')
    expect(trs()[0].querySelector('.sa-visually-hidden')).toBeNull()
    expect(el().querySelector('span[aria-label]')).toBeNull()
  })

  it('shows empty, loading and error states', async () => {
    await render({ rows: [], status: 'ready' })
    expect(el().textContent).toContain('No requests')
    await render({ rows: null, status: 'loading' })
    expect(el().querySelector('[role="status"]')).not.toBeNull()
    await render({ rows: null, status: 'error', errorCode: 'X' })
    let retried = false
    fixture.componentInstance.retry.subscribe(() => (retried = true))
    el().querySelector<HTMLButtonElement>('button')?.click()
    expect(retried).toBe(true)
  })
})
