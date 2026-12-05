import { TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { Observable, Subject, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { ConfirmService } from '@shared/services/confirm.service'
import { ToasterService } from '@shared/services/toaster.service'
import ar from '../../../assets/i18n/ar.json'
import en from '../../../assets/i18n/en.json'
import { USER_ACCOUNTS_API } from './user-accounts-api'
import { UserAccountsApi } from './user-accounts-api.types'
import { PasswordResetService } from './password-reset.service'

describe('PasswordResetService', () => {
  const confirm = jest.fn()
  const toaster = { success: jest.fn(), error: jest.fn() }

  function setup(resetPassword: () => Observable<void>) {
    const api: Partial<UserAccountsApi> = {
      resetPassword: jest.fn(resetPassword)
    }
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          preloadLangs: true,
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        { provide: USER_ACCOUNTS_API, useValue: api },
        { provide: ConfirmService, useValue: { confirm } },
        { provide: ToasterService, useValue: toaster }
      ]
    })
    return { svc: TestBed.inject(PasswordResetService), api }
  }

  beforeEach(() => {
    confirm.mockReset().mockResolvedValue(true)
    toaster.success.mockReset()
    toaster.error.mockReset()
  })

  it('confirms, calls the API and shows the success toast', async () => {
    const { svc, api } = setup(() => of(undefined))
    await expect(svc.reset('u1', 'Mona')).resolves.toBe('done')
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'USERS.resetPassword.confirm',
        params: { name: 'Mona' }
      })
    )
    expect(api.resetPassword).toHaveBeenCalledWith('u1')
    expect(toaster.success).toHaveBeenCalledWith('USERS.resetPassword.success')
    expect(toaster.error).not.toHaveBeenCalled()
    expect(svc.busy()).toBe(false)
  })

  it('does nothing when the confirmation is declined', async () => {
    confirm.mockResolvedValue(false)
    const { svc, api } = setup(() => of(undefined))
    await expect(svc.reset('u1', 'Mona')).resolves.toBe('cancelled')
    expect(api.resetPassword).not.toHaveBeenCalled()
    expect(toaster.success).not.toHaveBeenCalled()
  })

  it('shows the NoIdentityAccount text and a retry-later text for the 503', async () => {
    for (const [status, code] of [
      [409, 'SuperAdmin.Users.NoIdentityAccount'],
      [503, '503']
    ] as const) {
      toaster.error.mockReset()
      TestBed.resetTestingModule()
      const { svc } = setup(() =>
        throwError(() => new ApiError({ status, code }))
      )
      await expect(svc.reset('u1', 'Mona')).resolves.toBe('failed')
      expect(toaster.error).toHaveBeenCalledWith(`ERRORS.${code}`)
    }
  })

  it('shows the translated error key of a failure', async () => {
    const { svc } = setup(() =>
      throwError(
        () =>
          new ApiError({
            status: 409,
            code: 'SuperAdmin.Users.CannotResetOwnPassword'
          })
      )
    )
    await expect(svc.reset('u1', 'Me')).resolves.toBe('failed')
    expect(toaster.error).toHaveBeenCalledWith(
      'ERRORS.SuperAdmin.Users.CannotResetOwnPassword'
    )
    expect(svc.busy()).toBe(false)
  })

  it('falls back to the unknown error for an unmapped code', async () => {
    const { svc } = setup(() =>
      throwError(() => new ApiError({ status: 500, code: 'Weird.Code' }))
    )
    await svc.reset('u1', 'Me')
    expect(toaster.error).toHaveBeenCalledWith('ERRORS.Unknown')
  })

  it('is busy while the call is in flight and ignores a repeat for the same user', async () => {
    const pending = new Subject<void>()
    const { svc, api } = setup(() => pending)
    const first = svc.reset('u1', 'Mona')
    await Promise.resolve()
    await Promise.resolve()
    expect(svc.busy()).toBe(true)
    expect(svc.inFlightId()).toBe('u1')
    expect(svc.isInFlight('u1')).toBe(true)
    expect(svc.isInFlight('u2')).toBe(false)
    await expect(svc.reset('u1', 'Mona')).resolves.toBe('cancelled')
    expect(api.resetPassword).toHaveBeenCalledTimes(1)
    pending.next()
    pending.complete()
    await expect(first).resolves.toBe('done')
    expect(svc.busy()).toBe(false)
    expect(svc.isInFlight('u1')).toBe(false)
  })

  it('lets two different users be in flight independently', async () => {
    const calls = new Map<string, Subject<void>>()
    const { svc, api } = setup(() => new Subject<void>())
    ;(api.resetPassword as jest.Mock).mockImplementation((id: string) => {
      const s = new Subject<void>()
      calls.set(id, s)
      return s
    })
    const a = svc.reset('u1', 'A')
    const b = svc.reset('u2', 'B')
    for (let i = 0; i < 6; i++) await Promise.resolve()
    expect(svc.inFlightIds()).toEqual(['u1', 'u2'])
    calls.get('u1')!.next()
    calls.get('u1')!.complete()
    await expect(a).resolves.toBe('done')
    expect(svc.isInFlight('u1')).toBe(false)
    expect(svc.isInFlight('u2')).toBe(true)
    calls.get('u2')!.next()
    calls.get('u2')!.complete()
    await expect(b).resolves.toBe('done')
    expect(svc.busy()).toBe(false)
  })
})
