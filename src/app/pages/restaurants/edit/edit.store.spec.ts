import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { Router } from '@angular/router'
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco'
import { Observable, Subject, firstValueFrom, of, throwError } from 'rxjs'
import { AuthService } from '@core/auth/auth.service'
import { ApiError } from '@core/http/api-error'
import { ConfirmService } from '@shared/services/confirm.service'
import { ToasterService } from '@shared/services/toaster.service'
import { UnsavedChangesService } from '@shared/unsaved-changes/unsaved-changes.service'
import { UnsavedWorkDialogService } from '@shared/unsaved-changes/unsaved-work-dialog.service'
import { GrantsChangedService } from '@pages/support-requests/grants-changed.service'
import { GRANTS_API } from '@pages/support-requests/support-requests-api'
import type { Grant } from '@pages/support-requests/support-requests-api.types'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { RestaurantDetailsStore } from '../restaurant-details.store'
import { EditStore, fieldKeys } from './edit.store'
import { GRANT_EDIT_API } from './grant-edit-api'
import type { EditResponse } from './grant-edit-api.types'

const grant = (over: Partial<Grant> = {}): Grant => ({
  id: 'g1',
  number: 7,
  message: 'Please fix',
  createdAt: '2026-01-09T12:00:00Z',
  expiresAt: '2026-01-16T12:00:00Z',
  status: 'InProgress',
  isUrgent: false,
  holder: { id: 'me', name: 'Me' },
  version: 4,
  restaurant: { id: 'r1', nameAr: null, nameEn: 'R' },
  startedAt: null,
  completedAt: null,
  permissions: {
    canStart: false,
    canContinue: true,
    canTakeOver: false,
    canComplete: true
  },
  serverNow: '2026-01-10T12:00:00Z',
  ...over
})

const ok = <T>(section: T): Observable<EditResponse<T>> =>
  of({ section, expiresAt: '2026-01-16T12:00:00Z' })
const fail = (
  code: string,
  extra: Partial<ConstructorParameters<typeof ApiError>[0]> = {}
): Observable<never> =>
  throwError(() => new ApiError({ status: 409, code, ...extra }))

describe('EditStore', () => {
  const order: string[] = []
  const details = {
    expiresAt: signal<string | null>(null),
    patchSection: jest.fn(),
    refresh: jest.fn()
  }
  const grants = {
    getGrant: jest.fn(),
    complete: jest.fn()
  }
  const editApi = {
    updateBasics: jest.fn(),
    updateBranchLocation: jest.fn()
  }
  const userId = signal<string | null>('me')
  const confirm = jest.fn()
  const toaster = { warning: jest.fn(), error: jest.fn(), info: jest.fn() }
  const navigate = jest.fn()
  let hook: (() => Promise<void>) | null = null
  let dialogClose: (() => void) | null = null
  let dialogShow: jest.SpyInstance
  let store: EditStore
  let unsaved: UnsavedChangesService

  beforeEach(async () => {
    order.length = 0
    userId.set('me')
    jest.resetAllMocks()
    details.expiresAt.set(null)
    grants.getGrant.mockReturnValue(of(grant()))
    navigate.mockImplementation(async (cmd: unknown) => {
      order.push('navigate:' + JSON.stringify(cmd))
      return true
    })
    hook = null
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        EditStore,
        { provide: RestaurantDetailsStore, useValue: details },
        { provide: GRANTS_API, useValue: grants },
        { provide: GRANT_EDIT_API, useValue: editApi },
        { provide: ConfirmService, useValue: { confirm } },
        { provide: ToasterService, useValue: toaster },
        { provide: Router, useValue: { navigate } },
        {
          provide: AuthService,
          useValue: {
            userId,
            registerSessionEndHook: (h: () => Promise<void>) => {
              hook = h
              return () => undefined
            }
          }
        }
      ]
    })
    unsaved = TestBed.inject(UnsavedChangesService)
    const dialog = TestBed.inject(UnsavedWorkDialogService)
    const realClear = unsaved.clearAll.bind(unsaved)
    jest.spyOn(unsaved, 'clearAll').mockImplementation(() => {
      order.push('clearAll')
      return realClear()
    })
    dialogShow = jest.spyOn(dialog, 'show').mockImplementation((opts) => {
      order.push('dialog')
      return new Promise<void>((resolve) => {
        dialogClose = () => {
          order.push('dialogClosed')
          resolve()
        }
        void opts
      })
    })
    await firstValueFrom(TestBed.inject(TranslocoService).load('en'))
    store = TestBed.inject(EditStore)
    store.init('g1', 'r1')
  })

  const markDirty = (key = 'basics'): void =>
    store.markDirty(key, { label: key, getText: () => 'typed ' + key })

  it('starts editing, loads the grant and exposes holder and expiry', () => {
    expect(store.phase()).toBe('editing')
    expect(store.grantId()).toBe('g1')
    expect(store.holder()?.name).toBe('Me')
    expect(store.grant()?.number).toBe(7)
    expect(store.expiresAt()).toBe('2026-01-16T12:00:00Z')
    details.expiresAt.set('2026-01-17T00:00:00Z')
    expect(store.expiresAt()).toBe('2026-01-17T00:00:00Z')
  })

  it('every call carries grantId and never restaurantId; patchSection applies the response', async () => {
    editApi.updateBasics.mockReturnValue(ok({ nameEn: 'N' }))
    const saved = await store.save('basics', 'basics', (api, id) =>
      api.updateBasics(id, {} as never)
    )
    expect(saved).toBe(true)
    expect(editApi.updateBasics).toHaveBeenCalledWith('g1', {})
    expect(JSON.stringify(editApi.updateBasics.mock.calls)).not.toContain('r1')
    expect(details.patchSection).toHaveBeenCalledWith(
      'basics',
      { nameEn: 'N' },
      '2026-01-16T12:00:00Z'
    )
    expect(store.sectionState('basics')().status).toBe('saved')
  })

  it('moves pristine, dirty, saving, saved and unregisters on success', async () => {
    expect(store.sectionState('basics')().status).toBe('pristine')
    markDirty()
    expect(store.sectionState('basics')().status).toBe('dirty')
    expect(unsaved.hasUnsaved()).toBe(true)
    const subject = new Subject<EditResponse<unknown>>()
    editApi.updateBasics.mockReturnValue(subject)
    const p = store.save('basics', 'basics', (api, id) =>
      api.updateBasics(id, {} as never)
    )
    expect(store.sectionState('basics')().status).toBe('saving')
    expect(unsaved.hasUnsaved()).toBe(true)
    markDirty()
    expect(store.sectionState('basics')().status).toBe('saving')
    subject.next({ section: {}, expiresAt: 'x' })
    subject.complete()
    await p
    expect(store.sectionState('basics')().status).toBe('saved')
    expect(unsaved.hasUnsaved()).toBe(false)
    store.markPristine('basics')
    expect(store.sectionState('basics')().status).toBe('saved')
  })

  it('a dirty or saving section blocks leaving (registered, text readable)', () => {
    markDirty()
    expect(store.hasUnsaved()).toBe(true)
    expect(unsaved.snapshot()).toEqual([
      { sectionKey: 'basics', label: 'basics', text: 'typed basics' }
    ])
    store.markPristine('basics')
    expect(unsaved.hasUnsaved()).toBe(false)
    expect(store.sectionState('basics')().status).toBe('pristine')
  })

  it('discardUnsaved forgets dirty sections and their registrations', () => {
    markDirty()
    expect(store.hasUnsaved()).toBe(true)
    store.discardUnsaved()
    expect(store.hasUnsaved()).toBe(false)
    expect(unsaved.hasUnsaved()).toBe(false)
    expect(store.sectionState('basics')().status).toBe('pristine')
  })

  it('discardUnsaved keeps a section whose save is in flight', () => {
    editApi.updateBasics.mockReturnValue(new Subject())
    markDirty()
    void store.save('basics', 'basics', (api, id) =>
      api.updateBasics(id, {} as never)
    )
    store.discardUnsaved()
    expect(store.sectionState('basics')().status).toBe('saving')
    expect(unsaved.hasUnsaved()).toBe(true)
  })

  it('Done is blocked while a save is in flight', async () => {
    editApi.updateBasics.mockReturnValue(new Subject())
    void store.save('basics', 'basics', (api, id) =>
      api.updateBasics(id, {} as never)
    )
    expect(store.anySaving()).toBe(true)
    expect(store.doneDisabled()).toBe(true)
    expect(await store.done()).toBe('blocked')
    expect(confirm).not.toHaveBeenCalled()
    expect(grants.complete).not.toHaveBeenCalled()
    expect(toaster.warning).toHaveBeenCalled()
  })

  it('Done asks the question; No stays in edit mode', async () => {
    confirm.mockResolvedValue(false)
    expect(await store.done()).toBe('cancelled')
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'SUPPORT.doneDialog.question' })
    )
    expect(store.phase()).toBe('editing')
    expect(grants.complete).not.toHaveBeenCalled()
  })

  it('Done completes with the CURRENT version, clears registrations first, then navigates', async () => {
    markDirty()
    confirm.mockResolvedValue(true)
    grants.getGrant.mockReturnValue(of(grant({ version: 9 })))
    grants.complete.mockReturnValue(of(grant({ status: 'Done', version: 10 })))
    expect(await store.done()).toBe('completed')
    expect(grants.complete).toHaveBeenCalledWith('g1', 9)
    expect(order).toEqual(['clearAll', 'navigate:["/support-requests","g1"]'])
    expect(store.phase()).toBe('ended')
    expect(store.endReason()).toBe('done')
    expect(unsaved.hasUnsaved()).toBe(false)
  })

  it('a switch of the signed-in user to a non-holder ends edit mode like NotHolder', async () => {
    markDirty()
    TestBed.tick()
    userId.set('someone-else')
    TestBed.tick()
    await Promise.resolve()
    expect(store.phase()).toBe('ended')
    expect(store.endReason()).toBe('notHolder')
    expect(order[0]).toBe('clearAll')
    expect(order).toContain('dialog')
  })

  it('a switch of the signed-in user back to the holder keeps edit mode', () => {
    TestBed.tick()
    userId.set('me')
    TestBed.tick()
    expect(store.phase()).toBe('editing')
  })

  it('Done announces the grant change so the lists store refetches', async () => {
    const seen = jest.fn()
    TestBed.inject(GrantsChangedService).changed$.subscribe(seen)
    confirm.mockResolvedValue(true)
    grants.complete.mockReturnValue(of(grant({ status: 'Done', version: 10 })))
    expect(await store.done()).toBe('completed')
    expect(seen).toHaveBeenCalledTimes(1)
  })

  it('Done with a stale version refetches silently, says why and stays', async () => {
    confirm.mockResolvedValue(true)
    grants.complete.mockReturnValue(fail('Grant.StaleVersion'))
    expect(await store.done()).toBe('failed')
    expect(grants.getGrant).toHaveBeenCalledTimes(3)
    expect(toaster.info).toHaveBeenCalled()
    expect(toaster.error).not.toHaveBeenCalled()
    expect(store.phase()).toBe('editing')
  })

  it('Done answered NotHolder ends edit mode through the same path', async () => {
    confirm.mockResolvedValue(true)
    grants.complete.mockReturnValue(
      fail('Grant.NotHolder', {
        status: 403,
        holder: { id: 'c', name: 'Carol' }
      })
    )
    const p = store.done()
    await new Promise((r) => setTimeout(r))
    expect(order).toEqual(['clearAll', 'dialog'])
    dialogClose?.()
    expect(await p).toBe('ended')
  })

  it.each([
    ['Grant.Expired', 'expired', 'expired', undefined],
    ['Grant.NotHolder', 'notHolder', 'taken over|handled by Carol', 'Carol'],
    ['Grant.NotInProgress', 'notInProgress', 'not in progress', undefined]
  ])(
    '%s ends edit mode: registrations cleared, blocking dialog, then read-only redirect',
    async (code, reason, text, holderName) => {
      markDirty()
      editApi.updateBasics.mockReturnValue(
        fail(code, {
          status: 403,
          holder: holderName ? { id: 'c', name: holderName } : undefined
        })
      )
      const p = store.save('basics', 'basics', (api, id) =>
        api.updateBasics(id, {} as never)
      )
      await new Promise((r) => setTimeout(r))
      expect(order).toEqual(['clearAll', 'dialog'])
      const opts = dialogShow.mock.calls[0][0]
      expect(opts.items).toEqual([
        { sectionKey: 'basics', label: 'basics', text: 'typed basics' }
      ])
      expect(opts.message).toMatch(new RegExp(text, 'i'))
      expect(navigate).not.toHaveBeenCalled()
      expect(store.phase()).toBe('ended')
      expect(store.endReason()).toBe(reason)
      dialogClose?.()
      expect(await p).toBe(false)
      await new Promise((r) => setTimeout(r))
      expect(order).toEqual([
        'clearAll',
        'dialog',
        'dialogClosed',
        'navigate:["/restaurants","r1"]'
      ])
      // the leave guard has nothing left to ask about
      expect(unsaved.hasUnsaved()).toBe(false)
    }
  )

  it('a second ending error does not show a second dialog', async () => {
    editApi.updateBasics.mockReturnValue(fail('Grant.Expired'))
    const p1 = store.save('basics', 'basics', (a, id) =>
      a.updateBasics(id, {} as never)
    )
    await new Promise((r) => setTimeout(r))
    await store.endByServer(
      new ApiError({ status: 409, code: 'Grant.Expired' })
    )
    expect(dialogShow).toHaveBeenCalledTimes(1)
    dialogClose?.()
    await p1
  })

  it('400 field errors stay inline per section', async () => {
    editApi.updateBasics.mockReturnValue(
      throwError(
        () =>
          new ApiError({
            status: 400,
            code: 'Validation',
            validationErrors: [
              { code: 'Basics.NameAr', message: 'Name is required' }
            ]
          })
      )
    )
    expect(
      await store.save('basics', 'basics', (a, id) =>
        a.updateBasics(id, {} as never)
      )
    ).toBe(false)
    const s = store.sectionState('basics')()
    expect(s.status).toBe('error')
    expect(s.fieldErrors['nameAr']).toBeTruthy()
    expect(store.fieldError('basics', 'nameAr')()).toBeTruthy()
    expect(store.fieldError('basics', 'nameEn')()).toBeNull()
    expect(store.phase()).toBe('editing')
    expect(details.refresh).not.toHaveBeenCalled()
  })

  it('AggregateError (two or more field errors) shows the inline texts and no banner', async () => {
    editApi.updateBasics.mockReturnValue(
      throwError(
        () =>
          new ApiError({
            status: 400,
            code: 'AggregateError',
            message: 'Multiple errors occurred.',
            validationErrors: [
              { code: 'nameAr', message: 'SuperAdmin.Validation.Failed' },
              { code: 'nameEn', message: 'SuperAdmin.Validation.Failed' }
            ]
          })
      )
    )
    expect(
      await store.save('basics', 'basics', (a, id) =>
        a.updateBasics(id, {} as never)
      )
    ).toBe(false)
    const s = store.sectionState('basics')()
    expect(s.status).toBe('error')
    expect(s.message).toBeNull()
    expect(s.fieldErrors['nameAr']).toBeTruthy()
    expect(s.fieldErrors['nameEn']).toBeTruthy()
    expect(store.phase()).toBe('editing')
  })

  it('a single field error (code = the property name) shows its inline text', async () => {
    editApi.updateBasics.mockReturnValue(
      throwError(
        () =>
          new ApiError({
            status: 400,
            code: 'callCenterNumber',
            validationErrors: [
              {
                code: 'callCenterNumber',
                message: 'SuperAdmin.Validation.Failed'
              }
            ]
          })
      )
    )
    await store.save('basics', 'basics', (a, id) =>
      a.updateBasics(id, {} as never)
    )
    expect(store.fieldError('basics', 'callCenterNumber')()).toBeTruthy()
  })

  it('Grant.TargetNotFound refreshes the section', async () => {
    editApi.updateBasics.mockReturnValue(fail('Grant.TargetNotFound'))
    await store.save('basics', 'branch', (a, id) =>
      a.updateBasics(id, {} as never)
    )
    expect(details.refresh).toHaveBeenCalledTimes(1)
    expect(store.sectionState('basics')().message).toMatch(/no longer exists/i)
  })

  it('Grant.ReadOnlyField shows its message', async () => {
    editApi.updateBasics.mockReturnValue(
      fail('Grant.ReadOnlyField', { status: 400 })
    )
    await store.save('basics', 'basics', (a, id) =>
      a.updateBasics(id, {} as never)
    )
    const s = store.sectionState('basics')()
    expect(s.status).toBe('error')
    expect(s.message).toBe('This field cannot be changed.')
  })

  it('a 403 permission denial mid-edit keeps the text for the session-end warning', async () => {
    markDirty()
    editApi.updateBasics.mockReturnValue(
      fail('Forbidden', { status: 403, permission: 'x' })
    )
    await store.save('basics', 'basics', (a, id) =>
      a.updateBasics(id, {} as never)
    )
    expect(store.phase()).toBe('editing')
    expect(store.sectionState('basics')().status).toBe('error')
    expect(unsaved.hasUnsaved()).toBe(true)
    // the auth service runs the hook before the sign-out
    const run = hook?.()
    await new Promise((r) => setTimeout(r))
    expect(dialogShow).toHaveBeenCalledWith(
      expect.objectContaining({
        messageKey: 'COMMON.unsaved.sessionEnd',
        items: [{ sectionKey: 'basics', label: 'basics', text: 'typed basics' }]
      })
    )
    dialogClose?.()
    await run
    expect(unsaved.hasUnsaved()).toBe(false)
  })

  it('a session that cannot be renewed mid-edit warns about a saving section', async () => {
    editApi.updateBasics.mockReturnValue(new Subject())
    markDirty()
    void store.save('basics', 'basics', (a, id) =>
      a.updateBasics(id, {} as never)
    )
    const run = hook?.()
    await new Promise((r) => setTimeout(r))
    expect(dialogShow).toHaveBeenCalledWith(
      expect.objectContaining({ messageKey: 'COMMON.unsaved.sessionEnd' })
    )
    dialogClose?.()
    await run
  })

  it('ignores a second save while the section is saving', async () => {
    editApi.updateBasics.mockReturnValue(new Subject())
    void store.save('basics', 'basics', (a, id) =>
      a.updateBasics(id, {} as never)
    )
    expect(
      await store.save('basics', 'basics', (a, id) =>
        a.updateBasics(id, {} as never)
      )
    ).toBe(false)
    expect(editApi.updateBasics).toHaveBeenCalledTimes(1)
  })

  it('fieldKeys gives the path and the last segment', () => {
    expect(fieldKeys('Basics.NameAr')).toEqual(['basics.nameAr', 'nameAr'])
    expect(fieldKeys('days[0].from')).toEqual(['days[0].from', 'from'])
  })
  it('Done warns about dirty sections; keep editing cancels', async () => {
    markDirty()
    confirm.mockResolvedValueOnce(false)
    expect(await store.done()).toBe('cancelled')
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'RESTAURANTS.edit.doneUnsaved.message',
        params: { count: 1 }
      })
    )
    expect(store.phase()).toBe('editing')
    expect(unsaved.hasUnsaved()).toBe(true)
    expect(grants.complete).not.toHaveBeenCalled()
  })

  it('Done after confirming the discard asks the Done question', async () => {
    markDirty()
    confirm.mockResolvedValueOnce(true).mockResolvedValueOnce(true)
    grants.complete.mockReturnValue(of(grant({ status: 'Done' })))
    expect(await store.done()).toBe('completed')
    expect(confirm).toHaveBeenCalledTimes(2)
  })

  it('a late non-ending failure after edit mode ended does not re-register', async () => {
    const late = new Subject<EditResponse<unknown>>()
    editApi.updateBasics.mockReturnValue(late)
    markDirty('basics')
    const p1 = store.save('basics', 'basics', (a, id) =>
      a.updateBasics(id, {} as never)
    )
    editApi.updateBranchLocation.mockReturnValue(fail('Grant.Expired'))
    markDirty('loc')
    const p2 = store.save('loc', 'branch', (a, id) =>
      a.updateBranchLocation(id, 'b', {} as never)
    )
    await new Promise((r) => setTimeout(r))
    expect(unsaved.hasUnsaved()).toBe(false)
    late.error(new ApiError({ status: 500, code: 'Server' }))
    expect(await p1).toBe(false)
    expect(unsaved.hasUnsaved()).toBe(false)
    dialogClose?.()
    await p2
  })

  it('a failed save of a section the user already left is not re-registered or shown', async () => {
    const late = new Subject<EditResponse<unknown>>()
    editApi.updateBasics.mockReturnValue(late)
    markDirty('basics')
    const p = store.save('basics', 'basics', (api, id) =>
      api.updateBasics(id, {} as never)
    )
    // The leave guard ran while saving: Leave clears the registrations.
    unsaved.clearAll()
    store.discardUnsaved()
    late.error(new ApiError({ status: 500, code: 'Server' }))
    expect(await p).toBe(false)
    expect(unsaved.hasUnsaved()).toBe(false)
    expect(store.hasUnsaved()).toBe(false)
    expect(store.sectionState('basics')().status).toBe('pristine')
    expect(store.sectionState('basics')().message).toBeNull()
  })

  it('a failed save still shows its error when its section was not left', async () => {
    editApi.updateBasics.mockReturnValue(fail('Server'))
    markDirty('basics')
    await store.save('basics', 'basics', (api, id) =>
      api.updateBasics(id, {} as never)
    )
    expect(store.sectionState('basics')().status).toBe('error')
    expect(unsaved.hasUnsaved()).toBe(true)
  })

  it('text typed during an in-flight save stays dirty and registered', async () => {
    let text = 'one'
    store.markDirty('basics', { label: 'b', getText: () => text })
    const subject = new Subject<EditResponse<unknown>>()
    editApi.updateBasics.mockReturnValue(subject)
    const p = store.save('basics', 'basics', (a, id) =>
      a.updateBasics(id, {} as never)
    )
    text = 'two'
    subject.next({ section: {}, expiresAt: 'x' })
    subject.complete()
    expect(await p).toBe(true)
    expect(store.sectionState('basics')().status).toBe('dirty')
    expect(unsaved.hasUnsaved()).toBe(true)
  })

  it('serialises the saves of one branch so an older snapshot cannot arrive last', async () => {
    const first = new Subject<EditResponse<unknown>>()
    const second = new Subject<EditResponse<unknown>>()
    const callSecond = jest.fn(() => second)
    const p1 = store.save('branch:b1:hours', 'branch', () => first)
    const p2 = store.save('branch:b1:delivery', 'branch', callSecond)
    const other = store.save('branch:b2', 'branch', () =>
      of({ section: {}, expiresAt: 'x' })
    )
    expect(store.sectionState('branch:b1:delivery')().status).toBe('saving')
    await other
    expect(callSecond).not.toHaveBeenCalled()
    first.next({ section: { n: 1 }, expiresAt: 'x' })
    first.complete()
    await p1
    await new Promise((r) => setTimeout(r))
    expect(callSecond).toHaveBeenCalledTimes(1)
    second.next({ section: { n: 2 }, expiresAt: 'x' })
    second.complete()
    expect(await p2).toBe(true)
    expect(
      details.patchSection.mock.calls.map((c) => (c[1] as { n?: number }).n)
    ).toEqual([undefined, 1, 2])
  })

  it('still starts the next branch save after a failed one', async () => {
    const p1 = store.save('branch:b1', 'branch', () => fail('Server'))
    const p2 = store.save('branch:b1:hours', 'branch', () =>
      of({ section: {}, expiresAt: 'x' })
    )
    expect(await p1).toBe(false)
    expect(await p2).toBe(true)
  })
})
