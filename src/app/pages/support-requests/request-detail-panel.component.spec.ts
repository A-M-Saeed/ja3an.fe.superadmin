import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { Router, provideRouter } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { MessageService } from 'primeng/api'
import { Observable, Subject, of, throwError } from 'rxjs'
import { AuthService } from '@core/auth/auth.service'
import { ApiError } from '@core/http/api-error'
import { NOTIFICATIONS_REALTIME } from '@core/notifications/notifications-realtime'
import { ToasterService } from '@shared/services/toaster.service'
import ar from '../../../assets/i18n/ar.json'
import en from '../../../assets/i18n/en.json'
import { HOUR_MS } from './grant-rules'
import { GRANTS_API } from './support-requests-api'
import {
  ChangesPage,
  GRANT_ERROR,
  Grant,
  GrantPermissions,
  GrantsApi
} from './support-requests-api.types'
import { SUPPORT_REQUESTS_ROUTES } from './support-requests.routes'
import { TakeoverDialogService } from './takeover-dialog/takeover-dialog.service'

function makeGrant(
  over: Partial<Grant> = {},
  perms: Partial<GrantPermissions> = {}
): Grant {
  const created = Date.now() - HOUR_MS
  return {
    id: 'g1',
    number: 7,
    message: 'msg',
    createdAt: new Date(created).toISOString(),
    expiresAt: new Date(created + 168 * HOUR_MS).toISOString(),
    status: 'New',
    isUrgent: false,
    holder: null,
    version: 1,
    restaurant: { id: 'rest1', nameAr: null, nameEn: 'Rest' },
    startedAt: null,
    completedAt: null,
    permissions: {
      canStart: false,
      canContinue: false,
      canTakeOver: false,
      canComplete: false,
      ...perms
    },
    serverNow: new Date().toISOString(),
    ...over
  }
}

jest.setTimeout(30000)

const EDIT = ['/restaurants', 'rest1', 'edit', 'g1']

describe('RequestDetailPanelComponent actions', () => {
  let harness: RouterTestingHarness
  let api: jest.Mocked<GrantsApi>
  let dialog: { confirm: jest.Mock }
  let toaster: { error: jest.Mock }
  let current: Grant
  const el = (): HTMLElement => harness.routeNativeElement as HTMLElement
  const button = (label: string): HTMLButtonElement | undefined =>
    Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes(label)
    )

  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      harness.detectChanges()
      await harness.fixture.whenStable()
      await new Promise((resolve) => setTimeout(resolve))
    }
    harness.detectChanges()
  }

  async function render(grant: Grant): Promise<jest.SpyInstance> {
    current = grant
    api = {
      getNew: jest.fn(() =>
        of({ serverNow: new Date().toISOString(), items: [] })
      ),
      getAll: jest.fn(() =>
        of({
          serverNow: new Date().toISOString(),
          items: [],
          pageNumber: 1,
          pageSize: 20,
          totalCount: 0,
          tabCounts: {
            all: 0,
            red: 0,
            expired: 0,
            new: 0,
            inProgress: 0,
            done: 0
          }
        })
      ),
      getGrant: jest.fn(() => of(current)),
      getChanges: jest.fn(
        (id: string) =>
          of({
            serverNow: new Date().toISOString(),
            grantId: id,
            number: 7,
            items: [],
            pageNumber: 1,
            pageSize: 50,
            totalCount: 0
          }) as Observable<ChangesPage>
      ),
      start: jest.fn(),
      takeOver: jest.fn(),
      complete: jest.fn()
    } as unknown as jest.Mocked<GrantsApi>
    dialog = { confirm: jest.fn() }
    toaster = { error: jest.fn() }
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        provideRouter([
          { path: 'support-requests', children: SUPPORT_REQUESTS_ROUTES },
          { path: 'restaurants/:restaurantId/edit/:grantId', children: [] }
        ]),
        MessageService,
        { provide: GRANTS_API, useValue: api },
        { provide: TakeoverDialogService, useValue: dialog },
        { provide: ToasterService, useValue: toaster },
        { provide: AuthService, useValue: { userId: signal('u1') } },
        {
          provide: NOTIFICATIONS_REALTIME,
          useValue: {
            ping$: new Subject<void>(),
            reconnect$: new Subject<void>()
          }
        }
      ]
    })
    harness = await RouterTestingHarness.create()
    await harness.navigateByUrl('/support-requests/g1')
    await settle()
    return jest.spyOn(TestBed.inject(Router), 'navigate')
  }

  const err = (code: string, holder?: { id: string; name: string }) =>
    throwError(() => new ApiError({ status: 409, code, holder }))

  it('Start success navigates to the edit URL and refreshes the lists once', async () => {
    const nav = await render(makeGrant({}, { canStart: true }))
    api.start.mockReturnValue(
      of(makeGrant({ status: 'InProgress', version: 2 }))
    )
    const newCalls = api.getNew.mock.calls.length
    button('Start')!.click()
    await settle()
    expect(api.start).toHaveBeenCalledTimes(1)
    expect(api.start).toHaveBeenCalledWith('g1', 1)
    expect(nav).toHaveBeenCalledWith(EDIT)
    expect(api.getNew.mock.calls.length).toBe(newCalls + 1)
  })

  it('Start with AlreadyStarted shows the stale notice, refetches silently, no toast', async () => {
    const nav = await render(makeGrant({}, { canStart: true }))
    api.start.mockReturnValue(
      err(GRANT_ERROR.alreadyStarted, { id: 'u2', name: 'Omar' })
    )
    const gets = api.getGrant.mock.calls.length
    button('Start')!.click()
    await settle()
    expect(el().textContent).toContain('Someone else already acted')
    expect(api.getGrant.mock.calls.length).toBe(gets + 1)
    expect(toaster.error).not.toHaveBeenCalled()
    expect(nav).not.toHaveBeenCalledWith(EDIT)
  })

  it('a double click sends one Start request', async () => {
    await render(makeGrant({}, { canStart: true }))
    api.start.mockReturnValue(new Subject<Grant>())
    const b = button('Start')!
    b.click()
    b.click()
    await settle()
    expect(api.start).toHaveBeenCalledTimes(1)
    expect(button('Start')!.disabled).toBe(true)
  })

  it('Continue editing (holder) navigates to the edit URL', async () => {
    const nav = await render(
      makeGrant(
        { status: 'InProgress', holder: { id: 'u1', name: 'Me' } },
        { canContinue: true }
      )
    )
    button('Continue')!.click()
    await settle()
    expect(nav).toHaveBeenCalledWith(EDIT)
    expect(api.start).not.toHaveBeenCalled()
  })

  it('Take over asks with the holder name and sends the expected holder', async () => {
    const nav = await render(
      makeGrant(
        {
          status: 'InProgress',
          holder: { id: 'u2', name: 'Sara' },
          version: 3
        },
        { canTakeOver: true }
      )
    )
    dialog.confirm.mockResolvedValue(true)
    api.takeOver.mockReturnValue(
      of(makeGrant({ status: 'InProgress', version: 4 }))
    )
    button('Take over')!.click()
    await settle()
    expect(dialog.confirm).toHaveBeenCalledWith('Sara')
    expect(api.takeOver).toHaveBeenCalledWith('g1', 3, 'u2')
    expect(nav).toHaveBeenCalledWith(EDIT)
  })

  it('Cancel changes nothing', async () => {
    const nav = await render(
      makeGrant(
        { status: 'InProgress', holder: { id: 'u2', name: 'Sara' } },
        { canTakeOver: true }
      )
    )
    dialog.confirm.mockResolvedValue(false)
    button('Take over')!.click()
    await settle()
    expect(api.takeOver).not.toHaveBeenCalled()
    expect(nav).not.toHaveBeenCalledWith(EDIT)
    expect(button('Take over')!.disabled).toBe(false)
  })

  it('HolderChanged refetches and asks again with the new holder, then succeeds', async () => {
    const nav = await render(
      makeGrant(
        {
          status: 'InProgress',
          holder: { id: 'u2', name: 'Sara' },
          version: 3
        },
        { canTakeOver: true }
      )
    )
    dialog.confirm.mockResolvedValue(true)
    api.takeOver
      .mockReturnValueOnce(
        err(GRANT_ERROR.holderChanged, { id: 'u3', name: 'Omar' })
      )
      .mockReturnValueOnce(of(makeGrant({ status: 'InProgress', version: 6 })))
    current = makeGrant(
      { status: 'InProgress', holder: { id: 'u3', name: 'Omar' }, version: 5 },
      { canTakeOver: true }
    )
    button('Take over')!.click()
    await settle()
    expect(dialog.confirm.mock.calls.map((c) => c[0])).toEqual(['Sara', 'Omar'])
    expect(api.takeOver).toHaveBeenNthCalledWith(2, 'g1', 5, 'u3')
    expect(nav).toHaveBeenCalledWith(EDIT)
    expect(toaster.error).not.toHaveBeenCalled()
  })
  it('HolderChanged to the caller opens edit mode without asking again', async () => {
    const nav = await render(
      makeGrant(
        { status: 'InProgress', holder: { id: 'u2', name: 'Sara' } },
        { canTakeOver: true }
      )
    )
    dialog.confirm.mockResolvedValue(true)
    api.takeOver.mockReturnValueOnce(
      err(GRANT_ERROR.holderChanged, { id: 'me', name: 'Me' })
    )
    current = makeGrant(
      { status: 'InProgress', holder: { id: 'me', name: 'Me' }, version: 5 },
      { canContinue: true }
    )
    button('Take over')!.click()
    await settle()
    expect(dialog.confirm).toHaveBeenCalledTimes(1)
    expect(api.takeOver).toHaveBeenCalledTimes(1)
    expect(nav).toHaveBeenCalledWith(EDIT)
  })

  it('HolderChanged when the grant is no longer InProgress does not ask again', async () => {
    const nav = await render(
      makeGrant(
        { status: 'InProgress', holder: { id: 'u2', name: 'Sara' } },
        { canTakeOver: true }
      )
    )
    dialog.confirm.mockResolvedValue(true)
    api.takeOver.mockReturnValueOnce(
      err(GRANT_ERROR.holderChanged, { id: 'u3', name: 'Omar' })
    )
    current = makeGrant({ status: 'Done', holder: { id: 'u3', name: 'Omar' } })
    button('Take over')?.click()
    await settle()
    expect(dialog.confirm).toHaveBeenCalledTimes(1)
    expect(api.takeOver).toHaveBeenCalledTimes(1)
    expect(nav).not.toHaveBeenCalledWith(EDIT)
  })
})
