import { TestBed } from '@angular/core/testing'
import { NEVER, Observable, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { USER_ACCOUNTS_API } from '../user-accounts-api'
import { OwnerDetails, UserAccountsApi } from '../user-accounts-api.types'
import { USERS_API } from '../users-api'
import { UsersApi, UsersPage, UsersQuery } from '../users-api.types'
import { OwnerDetailsStore } from './owner-details.store'

const OWNER: OwnerDetails = {
  id: 'o1',
  name: 'Mona',
  email: 'mona@example.com',
  roles: ['RestaurantOwner'],
  restaurants: [
    { id: 'r1', nameEn: 'Nile', isActive: true, isPaid: true },
    { id: 'r2', nameEn: 'Delta', isActive: false, isPaid: false }
  ],
  signUpDate: '2026-03-04T10:00:00+02:00',
  isBlocked: false
}

const page = (n: number, q: UsersQuery): UsersPage => ({
  items: Array.from({ length: n }, (_, i) => ({
    id: `s${i}`,
    roles: ['RestaurantCashier'],
    isBlocked: false
  })),
  pageNumber: q.pageNumber,
  pageSize: q.pageSize,
  totalCount: 45
})

function setup(
  getOwner: () => Observable<OwnerDetails> = () => of(OWNER),
  search: (q: UsersQuery) => Observable<UsersPage> = (q) => of(page(20, q))
) {
  const searchCalls: UsersQuery[] = []
  const users: Partial<UsersApi> = {
    search: (q) => {
      searchCalls.push(q)
      return search(q)
    }
  }
  const accounts: Partial<UserAccountsApi> = { getOwner: jest.fn(getOwner) }
  TestBed.configureTestingModule({
    providers: [
      OwnerDetailsStore,
      { provide: USERS_API, useValue: users },
      { provide: USER_ACCOUNTS_API, useValue: accounts }
    ]
  })
  return { store: TestBed.inject(OwnerDetailsStore), searchCalls, accounts }
}

describe('OwnerDetailsStore', () => {
  it('does nothing until it is bound to an owner', () => {
    const { store, searchCalls } = setup()
    expect(store.owner().status).toBe('idle')
    expect(searchCalls).toHaveLength(0)
  })

  it('loads the owner and his staff (ownerId, staff type, page 1 of 20)', () => {
    const { store, searchCalls, accounts } = setup()
    store.load('o1')
    expect(accounts.getOwner).toHaveBeenCalledWith('o1')
    expect(store.owner().data?.restaurants).toHaveLength(2)
    expect(searchCalls).toEqual([
      {
        userType: 'RestaurantStaff',
        ownerId: 'o1',
        pageNumber: 1,
        pageSize: 20
      }
    ])
    expect(store.staffRows()).toHaveLength(20)
    expect(store.staffTotal()).toBe(45)
  })

  it('the same id is a no-op, another id reloads from page 1', () => {
    const { store, searchCalls } = setup()
    store.load('o1')
    store.setPage(2)
    store.load('o1')
    expect(searchCalls).toHaveLength(2)
    store.load('o2')
    expect(searchCalls.at(-1)).toMatchObject({ ownerId: 'o2', pageNumber: 1 })
    expect(store.pageNumber()).toBe(1)
  })

  it('pages the staff and accepts only 10, 20 and 50', () => {
    const { store, searchCalls } = setup()
    store.load('o1')
    store.setPage(3)
    expect(searchCalls.at(-1)).toMatchObject({ pageNumber: 3, pageSize: 20 })
    store.setPageSize(7)
    expect(store.pageSize()).toBe(20)
    store.setPageSize(50)
    expect(store.pageNumber()).toBe(1)
    expect(searchCalls.at(-1)).toMatchObject({ pageNumber: 1, pageSize: 50 })
  })

  it('flags an unknown owner as not found, other errors as failed', () => {
    const missing = setup(() =>
      throwError(
        () => new ApiError({ status: 404, code: 'SuperAdmin.Users.NotFound' })
      )
    )
    missing.store.load('x')
    expect(missing.store.notFound()).toBe(true)
    expect(missing.store.ownerFailed()).toBe(false)
    TestBed.resetTestingModule()
    const broken = setup(() =>
      throwError(() => new ApiError({ status: 500, code: 'Server' }))
    )
    broken.store.load('x')
    expect(broken.store.notFound()).toBe(false)
    expect(broken.store.ownerFailed()).toBe(true)
  })

  it('the owner and the staff fail and retry independently', () => {
    let failStaff = true
    const { store } = setup(
      () => of(OWNER),
      (q) =>
        failStaff
          ? throwError(() => new ApiError({ status: 500, code: 'Server' }))
          : of(page(2, q))
    )
    store.load('o1')
    expect(store.owner().status).toBe('ready')
    expect(store.staff().status).toBe('error')
    failStaff = false
    store.retryStaff()
    expect(store.staff().status).toBe('ready')
    expect(store.staffRows()).toHaveLength(2)
  })

  it('a slow staff list never blocks the owner card', () => {
    const { store } = setup(
      () => of(OWNER),
      () => NEVER
    )
    store.load('o1')
    expect(store.owner().status).toBe('ready')
    expect(store.staff().status).toBe('loading')
  })
})
