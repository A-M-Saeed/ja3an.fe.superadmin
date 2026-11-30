import { TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { Observable, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { ConfirmService } from '@shared/services/confirm.service'
import { ToasterService } from '@shared/services/toaster.service'
import ar from '../../../assets/i18n/ar.json'
import en from '../../../assets/i18n/en.json'
import { USER_ACCOUNTS_API } from '../users/user-accounts-api'
import { UserAccountsApi } from '../users/user-accounts-api.types'
import { USERS_API } from '../users/users-api'
import { UsersApi, UsersPage, UsersQuery } from '../users/users-api.types'
import { PlatformStaffStore } from './platform-staff.store'

const page = (q: UsersQuery): UsersPage => ({
  items: [
    { id: 'p1', name: 'One', roles: ['SystemOwner'], isBlocked: false },
    { id: 'p2', name: 'Two', roles: ['SystemSupport'], isBlocked: false }
  ],
  pageNumber: q.pageNumber,
  pageSize: q.pageSize,
  totalCount: 2
})

describe('PlatformStaffStore', () => {
  const confirm = jest.fn()
  const toaster = { success: jest.fn(), error: jest.fn() }

  function setup(
    changePlatformRole: () => Observable<void> = () => of(undefined)
  ) {
    const calls: UsersQuery[] = []
    const users: Partial<UsersApi> = {
      search: (q) => {
        calls.push(q)
        return of(page(q))
      }
    }
    const accounts: Partial<UserAccountsApi> = {
      changePlatformRole: jest.fn(changePlatformRole)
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
        PlatformStaffStore,
        { provide: USERS_API, useValue: users },
        { provide: USER_ACCOUNTS_API, useValue: accounts },
        { provide: ConfirmService, useValue: { confirm } },
        { provide: ToasterService, useValue: toaster }
      ]
    })
    return { store: TestBed.inject(PlatformStaffStore), calls, accounts }
  }

  beforeEach(() => {
    confirm.mockReset().mockResolvedValue(true)
    toaster.success.mockReset()
    toaster.error.mockReset()
  })

  it('lists platform users only, page 1 of 20', () => {
    const { store, calls } = setup()
    expect(calls).toEqual([
      { userType: 'PlatformUser', pageNumber: 1, pageSize: 20 }
    ])
    expect(store.rows()).toHaveLength(2)
    expect(store.totalCount()).toBe(2)
  })

  it('pages, accepting only 10, 20 and 50', () => {
    const { store, calls } = setup()
    store.setPage(2)
    expect(calls.at(-1)).toMatchObject({ pageNumber: 2 })
    store.setPageSize(9)
    expect(store.pageSize()).toBe(20)
    store.setPageSize(10)
    expect(calls.at(-1)).toMatchObject({ pageNumber: 1, pageSize: 10 })
  })

  it('confirms, changes the role, toasts and reloads', async () => {
    const { store, calls, accounts } = setup()
    const before = calls.length
    await expect(
      store.changeRole('p2', 'Two', 'SystemAdmin', 'System admin')
    ).resolves.toBe('done')
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        params: { name: 'Two', role: 'System admin' }
      })
    )
    expect(accounts.changePlatformRole).toHaveBeenCalledWith(
      'p2',
      'SystemAdmin'
    )
    expect(toaster.success).toHaveBeenCalledWith(
      'USERS.platformStaff.roleChanged'
    )
    expect(calls.length).toBe(before + 1)
    expect(store.roleBusyId()).toBeNull()
  })

  it('does nothing when the confirmation is declined', async () => {
    confirm.mockResolvedValue(false)
    const { store, accounts } = setup()
    await expect(
      store.changeRole('p2', 'Two', 'SystemAdmin', 'System admin')
    ).resolves.toBe('cancelled')
    expect(accounts.changePlatformRole).not.toHaveBeenCalled()
  })

  it('shows the translated error and reloads on LastSystemOwner', async () => {
    const { store, calls } = setup(() =>
      throwError(
        () =>
          new ApiError({
            status: 409,
            code: 'SuperAdmin.Users.LastSystemOwner'
          })
      )
    )
    const before = calls.length
    await expect(
      store.changeRole('p1', 'One', 'SystemAdmin', 'System admin')
    ).resolves.toBe('failed')
    expect(toaster.error).toHaveBeenCalledWith(
      'ERRORS.SuperAdmin.Users.LastSystemOwner'
    )
    expect(calls.length).toBe(before + 1)
    expect(toaster.success).not.toHaveBeenCalled()
  })

  it('shows CannotChangeOwnRole from the server', async () => {
    const { store } = setup(() =>
      throwError(
        () =>
          new ApiError({
            status: 409,
            code: 'SuperAdmin.Users.CannotChangeOwnRole'
          })
      )
    )
    await store.changeRole('me', 'Me', 'SystemSupport', 'System support')
    expect(toaster.error).toHaveBeenCalledWith(
      'ERRORS.SuperAdmin.Users.CannotChangeOwnRole'
    )
  })
})
