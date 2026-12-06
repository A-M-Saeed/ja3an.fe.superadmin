import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { Observable, of, throwError } from 'rxjs'
import { AuthService } from '@core/auth/auth.service'
import { ApiError } from '@core/http/api-error'
import { GrantDetailStore } from './grant-detail.store'
import { GRANTS_API } from './support-requests-api'
import {
  CHANGES_PAGE_SIZE,
  ChangeEntry,
  ChangesPage,
  Grant,
  GrantsApi
} from './support-requests-api.types'

const grantOf = (version = 1): Grant => ({
  id: 'g1',
  number: 5,
  message: 'm',
  createdAt: '2026-11-18T10:00:00Z',
  expiresAt: '2026-11-25T10:00:00Z',
  status: 'New',
  isUrgent: false,
  holder: null,
  version,
  restaurant: { id: 'r1', nameAr: null, nameEn: 'R' },
  startedAt: null,
  completedAt: null,
  permissions: {
    canStart: true,
    canContinue: false,
    canTakeOver: false,
    canComplete: false
  },
  serverNow: '2026-11-20T10:00:00Z'
})

const change = (n: number): ChangeEntry => ({
  id: `c${n}`,
  kind: 'Change',
  area: 'Basics',
  subArea: null,
  action: 'Updated',
  targetNameAr: null,
  targetNameEn: null,
  actor: { id: 'u', name: 'U' },
  at: `2026-11-19T10:00:${String(n % 60).padStart(2, '0')}Z`,
  takeOver: null
})

/** The server: `total` entries c1..c<total> ascending by `at`. */
function serverChanges(total: number) {
  return (id: string, pageNumber = 1, pageSize = CHANGES_PAGE_SIZE) => {
    const all = Array.from({ length: total }, (_, i) => change(i + 1))
    const start = (pageNumber - 1) * pageSize
    const page: ChangesPage = {
      serverNow: '2026-11-20T10:00:00Z',
      grantId: id,
      number: 5,
      items: all.slice(start, start + pageSize),
      pageNumber,
      pageSize,
      totalCount: total
    }
    return of(page)
  }
}

describe('GrantDetailStore', () => {
  let api: jest.Mocked<GrantsApi>
  let userId: ReturnType<typeof signal<string | null>>

  function create(): GrantDetailStore {
    TestBed.configureTestingModule({
      providers: [
        GrantDetailStore,
        { provide: GRANTS_API, useValue: api },
        { provide: AuthService, useValue: { userId } }
      ]
    })
    const store = TestBed.inject(GrantDetailStore)
    TestBed.tick()
    return store
  }

  beforeEach(() => {
    userId = signal<string | null>('u1')
    api = {
      getNew: jest.fn(),
      getAll: jest.fn(),
      getGrant: jest.fn<Observable<Grant>, [string]>(() => of(grantOf())),
      start: jest.fn(),
      takeOver: jest.fn(),
      complete: jest.fn(),
      getChanges: jest.fn(serverChanges(0))
    }
  })

  it('loads the grant and an empty changes list with one request', () => {
    const store = create()
    store.load('g1')
    expect(store.grant().data?.version).toBe(1)
    expect(store.changes().data?.items).toEqual([])
    expect(api.getChanges).toHaveBeenCalledTimes(1)
    expect(api.getChanges).toHaveBeenCalledWith('g1', 1, 50)
  })

  it('shows 120 changes newest first with two requests per page', () => {
    api.getChanges.mockImplementation(serverChanges(120))
    const store = create()
    store.load('g1')
    // Uneven last server page: 20 rows (c101..c120), newest first.
    expect(api.getChanges.mock.calls).toEqual([
      ['g1', 1, 50],
      ['g1', 3, 50]
    ])
    const page1 = store.changes().data
    expect(page1?.pageNumber).toBe(1)
    expect(page1?.totalPages).toBe(3)
    expect(page1?.items).toHaveLength(20)
    expect(page1?.items[0].id).toBe('c120')
    expect(page1?.items[19].id).toBe('c101')

    api.getChanges.mockClear()
    store.setChangesPage(2)
    expect(api.getChanges.mock.calls).toEqual([
      ['g1', 1, 50],
      ['g1', 2, 50]
    ])
    expect(store.changes().data?.items[0].id).toBe('c100')
    expect(store.changes().data?.items[49].id).toBe('c51')

    api.getChanges.mockClear()
    store.setChangesPage(3)
    // UI page 3 is server page 1: the first request already holds it.
    expect(api.getChanges).toHaveBeenCalledTimes(1)
    expect(store.changes().data?.items[0].id).toBe('c50')
    expect(store.changes().data?.items[49].id).toBe('c1')
  })

  it('an exact multiple of the page size has no short page', () => {
    api.getChanges.mockImplementation(serverChanges(100))
    const store = create()
    store.load('g1')
    expect(store.changes().data?.items).toHaveLength(50)
    expect(store.changes().data?.items[0].id).toBe('c100')
  })

  it('a page past the end is clamped to the last page', () => {
    api.getChanges.mockImplementation(serverChanges(60))
    const store = create()
    store.load('g1')
    store.setChangesPage(9)
    expect(store.changesPage()).toBe(2)
    expect(store.changes().data?.pageNumber).toBe(2)
  })

  it('gives the not found state on Grant.NotFound', () => {
    api.getGrant.mockReturnValue(
      throwError(() => new ApiError({ status: 404, code: 'Grant.NotFound' }))
    )
    const store = create()
    store.load('missing')
    expect(store.notFound()).toBe(true)
  })

  it('grant and changes fail independently with their own Retry', () => {
    api.getChanges.mockReturnValueOnce(
      throwError(() => new ApiError({ status: 500, code: 'Server' }))
    )
    const store = create()
    store.load('g1')
    expect(store.grant().status).toBe('ready')
    expect(store.changes().status).toBe('error')
    expect(store.notFound()).toBe(false)
    store.retryChanges()
    expect(store.changes().status).toBe('ready')
    expect(api.getGrant).toHaveBeenCalledTimes(1)
  })

  it('StaleVersion silently refetches the grant and sets the stale notice', () => {
    const store = create()
    store.load('g1')
    api.getGrant.mockReturnValue(of(grantOf(2)))
    const reaction = store.handleActionError(
      new ApiError({ status: 409, code: 'Grant.StaleVersion' })
    )
    expect(reaction.handled).toBe(true)
    expect(api.getGrant).toHaveBeenCalledTimes(2)
    expect(store.grant().data?.version).toBe(2)
    expect(store.notice()).toBe('SUPPORT.stale.version')
    store.clearNotice()
    expect(store.notice()).toBeNull()
  })

  it.each([
    ['Grant.AlreadyStarted', 'SUPPORT.stale.holder'],
    ['Grant.HolderChanged', 'SUPPORT.stale.holder'],
    ['Grant.NotHolder', 'SUPPORT.stale.holder'],
    ['Grant.AlreadyDone', 'SUPPORT.stale.version'],
    ['Grant.NotInProgress', 'SUPPORT.stale.version'],
    ['Grant.Expired', 'SUPPORT.stale.version']
  ])('%s refetches and sets %s', (code, notice) => {
    const store = create()
    store.load('g1')
    const holder = { id: 'h', name: 'Holder' }
    const reaction = store.handleActionError(
      new ApiError({ status: 409, code, holder })
    )
    expect(reaction.handled).toBe(true)
    expect(reaction.endEdit).toBe(code === 'Grant.NotHolder')
    expect(api.getGrant).toHaveBeenCalledTimes(2)
    expect(store.notice()).toBe(notice)
  })

  it('hands the holder of the failed body back to the caller', () => {
    const store = create()
    store.load('g1')
    const holder = { id: 'h', name: 'Holder' }
    const reaction = store.handleActionError(
      new ApiError({ status: 409, code: 'Grant.HolderChanged', holder })
    )
    expect(reaction.holder).toEqual(holder)
  })

  it('AlreadyHolder asks the caller to open edit mode', () => {
    const store = create()
    store.load('g1')
    const reaction = store.handleActionError(
      new ApiError({ status: 409, code: 'Grant.AlreadyHolder' })
    )
    expect(reaction.openEdit).toBe(true)
    expect(store.notice()).toBeNull()
  })

  it('NotFound on an action gives the not found state without a refetch', () => {
    const store = create()
    store.load('g1')
    const reaction = store.handleActionError(
      new ApiError({ status: 404, code: 'Grant.NotFound' })
    )
    expect(reaction.notFound).toBe(true)
    expect(store.notFound()).toBe(true)
    expect(api.getGrant).toHaveBeenCalledTimes(1)
  })

  it('leaves an unknown error alone', () => {
    const store = create()
    store.load('g1')
    const reaction = store.handleActionError(
      new ApiError({ status: 500, code: 'Server' })
    )
    expect(reaction.handled).toBe(false)
    expect(api.getGrant).toHaveBeenCalledTimes(1)
    expect(store.notice()).toBeNull()
  })

  it('applyGrant shows the action result without a grant request', () => {
    const store = create()
    store.load('g1')
    store.applyGrant(grantOf(3))
    expect(store.grant().data?.version).toBe(3)
    expect(api.getGrant).toHaveBeenCalledTimes(1)
    expect(api.getChanges).toHaveBeenCalledTimes(2)
  })

  it('highlights the newest change when opened from a notification', () => {
    api.getChanges.mockImplementation(serverChanges(3))
    const store = create()
    store.load('g1', { fromNotification: true })
    expect(store.fromNotification()).toBe(true)
    expect(store.highlightChangeId()).toBe('c3')
    store.highlightChange('c1')
    expect(store.highlightChangeId()).toBe('c1')
  })

  it('highlights nothing for a normal visit', () => {
    api.getChanges.mockImplementation(serverChanges(3))
    const store = create()
    store.load('g1')
    expect(store.highlightChangeId()).toBeNull()
  })

  it('a changed session user refetches the open grant once', () => {
    const store = create()
    store.load('g1')
    userId.set('u2')
    TestBed.tick()
    expect(api.getGrant).toHaveBeenCalledTimes(2)
    expect(store.grantId()).toBe('g1')
  })

  it('does nothing on a user change before a grant is opened', () => {
    create()
    userId.set('u2')
    TestBed.tick()
    expect(api.getGrant).not.toHaveBeenCalled()
  })
})
