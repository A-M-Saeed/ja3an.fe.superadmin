import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { ServerClock } from '@core/time/server-clock.service'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { HOUR_MS, VALIDITY_MS } from '../grant-rules'
import type { ChangeEntry, Grant } from '../support-requests-api.types'
import { RequestDetailComponent } from './request-detail.component'

const NOW = Date.parse('2026-06-10T12:00:00Z')
const clockNow = signal(NOW)

const grant = (ageHours: number, over: Partial<Grant> = {}): Grant => {
  const created = NOW - ageHours * HOUR_MS
  return {
    id: 'g1',
    number: 7,
    message: 'Please change the logo',
    createdAt: new Date(created).toISOString(),
    expiresAt: new Date(created + VALIDITY_MS).toISOString(),
    status: 'New',
    isUrgent: false,
    holder: null,
    version: 1,
    restaurant: { id: 'r1', nameAr: 'النيل', nameEn: 'Nile' },
    startedAt: null,
    completedAt: null,
    serverNow: new Date(NOW).toISOString(),
    permissions: {
      canStart: true,
      canContinue: false,
      canTakeOver: false,
      canComplete: false
    },
    ...over
  }
}

const entry = (over: Partial<ChangeEntry>): ChangeEntry => ({
  id: 'c1',
  kind: 'Change',
  area: 'Basics',
  subArea: 'Logo',
  action: 'Updated',
  targetNameAr: null,
  targetNameEn: null,
  actor: { id: 'a', name: 'Sara' },
  at: new Date(NOW - HOUR_MS).toISOString(),
  takeOver: null,
  ...over
})

describe('RequestDetailComponent', () => {
  let fixture: ComponentFixture<RequestDetailComponent>
  const el = (): HTMLElement => fixture.nativeElement
  const buttons = (): string[] =>
    Array.from(el().querySelectorAll('.rd__actions button')).map(
      (b) => b.textContent?.trim() ?? ''
    )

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
        RequestDetailComponent,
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
    fixture = TestBed.createComponent(RequestDetailComponent)
  })

  it('shows number, restaurant, status text and time remaining', async () => {
    await render({ grant: grant(10) })
    const text = el().textContent ?? ''
    expect(text).toContain('Request 7')
    expect(text).toContain('Nile')
    expect(text).toContain('New')
    expect(text).toContain('6 days left')
  })

  it.each([
    ['suggestion', 'Suggestion'],
    ['complaint', 'Complaint'],
    ['support', 'Support'],
    ['something-new', 'Other'],
    [undefined, 'Other'],
    [null, 'Other']
  ])('shows the complaint type %p as %s', async (type, label) => {
    await render({ grant: grant(10, { complainType: type }) })
    expect(el().querySelector('.rd__tag')?.textContent?.trim()).toBe(label)
    expect(el().textContent).not.toContain('something-new')
  })

  it('shows Start for a New grant the server allows', async () => {
    await render({ grant: grant(10) })
    expect(buttons()).toEqual(['Start'])
  })

  it('shows Continue editing only for the holder', async () => {
    const holder = { id: 'a', name: 'Sara' }
    await render({
      grant: grant(10, {
        status: 'InProgress',
        holder,
        permissions: {
          canStart: false,
          canContinue: true,
          canTakeOver: false,
          canComplete: true
        }
      })
    })
    expect(buttons()).toEqual(['Continue editing'])
    const holderRow = Array.from(
      el().querySelectorAll('.rd__facts > div')
    ).find((d) => d.querySelector('dt')?.textContent?.trim() === 'Handled by')
    expect(holderRow?.querySelector('dd')?.textContent?.trim()).toBe('Sara')
    expect(el().textContent).not.toContain('Handled by Handled by')
  })

  it('shows Take over for a non-holder on Yellow, never Continue', async () => {
    await render({
      grant: grant(10, {
        status: 'InProgress',
        holder: { id: 'b', name: 'Omar' },
        permissions: {
          canStart: false,
          canContinue: false,
          canTakeOver: true,
          canComplete: false
        }
      })
    })
    expect(buttons()).toEqual(['Take over'])
  })

  it('shows no action when the server does not allow it', async () => {
    await render({
      grant: grant(10, {
        permissions: {
          canStart: false,
          canContinue: false,
          canTakeOver: false,
          canComplete: false
        }
      })
    })
    expect(buttons()).toEqual([])
  })

  it('hides actions once the server clock passes expiry', async () => {
    await render({ grant: grant(10) })
    expect(buttons()).toEqual(['Start'])
    clockNow.set(NOW + 7 * 24 * HOUR_MS)
    await render({})
    expect(buttons()).toEqual([])
    expect(el().textContent).toContain('Expired')
  })

  it('emits the action outputs', async () => {
    await render({ grant: grant(10) })
    let started = false
    fixture.componentInstance.start.subscribe(() => (started = true))
    el().querySelector<HTMLButtonElement>('.rd__actions button')?.click()
    expect(started).toBe(true)
  })

  it('shows no action for Done', async () => {
    await render({
      grant: grant(10, {
        status: 'Done',
        completedAt: new Date(NOW).toISOString(),
        permissions: {
          canStart: true,
          canContinue: true,
          canTakeOver: true,
          canComplete: true
        }
      }),
      changes: [],
      changesStatus: 'ready'
    })
    expect(buttons()).toEqual([])
  })

  it('renders the message as text, not HTML', async () => {
    await render({ grant: grant(10, { message: '<b>x</b>' }) })
    expect(el().querySelector('.rd__text b')).toBeNull()
    expect(el().querySelector('.rd__text')?.textContent).toBe('<b>x</b>')
  })

  it('renders changes with labels, generic fallbacks and a takeover entry', async () => {
    await render({
      grant: grant(10, { status: 'Done' }),
      changesStatus: 'ready',
      changesTotal: 5,
      changes: [
        entry({ id: '1' }),
        entry({
          id: '2',
          area: 'Weird',
          subArea: 'Odd',
          action: 'Exploded'
        }),
        entry({
          id: '3',
          kind: 'TakeOver',
          area: null,
          subArea: null,
          action: null,
          takeOver: { fromId: 'a', fromName: 'Sara', toId: 'b', toName: 'Omar' }
        }),
        entry({ id: '4', kind: 'Start' }),
        entry({ id: '5', kind: 'Complete' })
      ]
    })
    const items = Array.from(el().querySelectorAll('.rd__what')).map(
      (n) => n.textContent ?? ''
    )
    expect(items[0]).toContain('Updated')
    expect(items[0]).toContain('Basics')
    expect(items[0]).toContain('Logo')
    expect(items[1]).toContain('Other area')
    expect(items[1]).toContain('Other section')
    expect(items[1]).toContain('Changed')
    expect(items[2]).toContain('Sara')
    expect(items[2]).toContain('Omar')
    expect(items[2]).toContain('7')
    expect(items[3]).toContain('started')
    expect(items[4]).toContain('completed')
    expect(el().textContent).not.toMatch(/before|after|old value|new value/i)
  })

  it('labels the shown range from the real entries (57 entries: 1-7 then 8-57)', async () => {
    const make = (n: number) =>
      Array.from({ length: n }, (_, i) => entry({ id: `c${i}` }))
    const summary = () =>
      el().querySelector('.pg__summary')?.textContent?.replace(/\s+/g, ' ')
    await render({
      grant: grant(10, { status: 'Done' }),
      changesStatus: 'ready',
      changesTotal: 57,
      pageNumber: 1,
      pageSize: 50,
      changes: make(7)
    })
    expect(summary()).toContain('1-7')
    expect(summary()).toContain('57')
    await render({ pageNumber: 2, changes: make(50) })
    expect(summary()).toContain('8-57')
  })

  it('has no page-size selector on the changes list', async () => {
    await render({
      grant: grant(10, { status: 'Done' }),
      changesStatus: 'ready',
      changesTotal: 57,
      pageSize: 50,
      changes: [entry({ id: 'x' })]
    })
    expect(el().querySelector('.p-paginator')).not.toBeNull()
    expect(el().querySelector('.p-select, p-select')).toBeNull()
  })

  it('hides the changes list for an open grant', async () => {
    await render({ grant: grant(10), changes: [], changesStatus: 'ready' })
    expect(el().querySelector('.rd__changes')).toBeNull()
  })

  it('shows request not found', async () => {
    await render({
      grant: null,
      status: 'error',
      errorCode: 'Grant.NotFound'
    })
    expect(el().textContent).toContain('Request not found.')
    let closed = false
    fixture.componentInstance.closed.subscribe(() => (closed = true))
    el().querySelector<HTMLButtonElement>('button')?.click()
    expect(closed).toBe(true)
  })

  it('shows the notice and a Retry for a failed grant load', async () => {
    await render({ grant: null, status: 'error', errorCode: 'X' })
    let retried = false
    fixture.componentInstance.retryGrant.subscribe(() => (retried = true))
    el().querySelector<HTMLButtonElement>('button')?.click()
    expect(retried).toBe(true)
    await render({
      grant: grant(10),
      status: 'ready',
      notice: 'SUPPORT.stale.holder'
    })
    expect(el().textContent).toContain('Someone else already acted')
  })
})
