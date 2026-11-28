import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { AuthService } from '../../auth/auth.service'
import { MOCK_ADMINS } from '../../auth/mock/auth-mock.data'
import { mockStore } from '../../mocks/mock-store'
import { provideZeroLatencyMocks } from '../../mocks/testing/mock-test-providers'
import { installMockStateReset } from '../../mocks/testing/reset-mock-state'
import { LanguageService } from '../../transloco/language.service'
import { NOTIFICATION_CATEGORY } from '../notifications-api.types'
import {
  LARGE_INBOX_EXTRA_UNREAD,
  MOCK_ADMIN_WITH_LARGE_INBOX,
  MOCK_GRANT_IDS,
  SEEDED_EXPIRING_NOTIFIED_GRANT_IDS
} from './notifications-mock.data'
import { NotificationsMockService } from './notifications-mock.service'

const [A, B, C] = MOCK_ADMINS

describe('NotificationsMockService', () => {
  installMockStateReset()
  let svc: NotificationsMockService
  let userId: ReturnType<typeof signal<string | null>>
  let lang: ReturnType<typeof signal<'ar' | 'en'>>

  beforeEach(() => {
    userId = signal<string | null>(A.id)
    lang = signal<'ar' | 'en'>('en')
    TestBed.configureTestingModule({
      providers: [
        provideZeroLatencyMocks(),
        { provide: AuthService, useValue: { userId } },
        { provide: LanguageService, useValue: { lang } }
      ]
    })
    svc = TestBed.inject(NotificationsMockService)
  })

  it('seeds every admin with the three categories and a read row', async () => {
    for (const admin of [A, C]) {
      userId.set(admin.id)
      const page = await firstValueFrom(
        svc.getMy({ pageNumber: 1, pageSize: 50 })
      )
      const codes = page.items.map((i) => i.categoryCode)
      expect(page.totalCount).toBeGreaterThanOrEqual(3)
      expect(codes).toEqual(
        expect.arrayContaining([
          NOTIFICATION_CATEGORY.supportRequestNew,
          NOTIFICATION_CATEGORY.supportGrantExpiring,
          NOTIFICATION_CATEGORY.supportRequestTakenOver
        ])
      )
      expect(page.items.some((i) => i.isRead)).toBe(true)
      const created = page.items.find(
        (i) => i.categoryCode === NOTIFICATION_CATEGORY.supportRequestNew
      )
      expect(created?.actionLink).toMatch(
        /^superadmin:support-requests\/[0-9a-f-]{36}$/
      )
    }
    expect(SEEDED_EXPIRING_NOTIFIED_GRANT_IDS).toContain(MOCK_GRANT_IDS.urgent)
  })

  it('returns the paging shape', async () => {
    userId.set(B.id)
    const page = await firstValueFrom(
      svc.getMy({ pageNumber: 2, pageSize: 10 })
    )
    expect(page).toMatchObject({ pageNumber: 2, pageSize: 10 })
    expect(page.items).toHaveLength(10)
    expect(page.totalCount).toBeGreaterThan(100)
  })

  it('filters by category and by unread only', async () => {
    const urgent = await firstValueFrom(
      svc.getMy({
        pageNumber: 1,
        pageSize: 50,
        categoryCode: NOTIFICATION_CATEGORY.supportGrantExpiring
      })
    )
    expect(urgent.items.every((i) => i.priority === 'Critical')).toBe(true)
    const unread = await firstValueFrom(
      svc.getMy({ pageNumber: 1, pageSize: 50, unreadOnly: true })
    )
    expect(unread.items.every((i) => !i.isRead)).toBe(true)
  })

  it('getMyLatest is newest first, at most five', async () => {
    userId.set(B.id)
    const latest = await firstValueFrom(svc.getMyLatest())
    expect(latest).toHaveLength(5)
    const times = latest.map((i) => Date.parse(i.createdAt))
    expect(times).toEqual([...times].sort((x, y) => y - x))
  })

  it('counts unread rows; admin B has more than 100 for the 99+ cap', async () => {
    expect(MOCK_ADMIN_WITH_LARGE_INBOX.id).toBe(B.id)
    expect(await firstValueFrom(svc.getMyUnreadCount())).toBeLessThan(100)
    userId.set(B.id)
    expect(await firstValueFrom(svc.getMyUnreadCount())).toBeGreaterThan(100)
    expect(LARGE_INBOX_EXTRA_UNREAD).toBeGreaterThan(98)
  })

  it('marks one row read and then all rows read', async () => {
    const before = await firstValueFrom(svc.getMyUnreadCount())
    const [first] = (
      await firstValueFrom(
        svc.getMy({ pageNumber: 1, pageSize: 50, unreadOnly: true })
      )
    ).items
    await firstValueFrom(svc.markAsRead(first.id))
    expect(await firstValueFrom(svc.getMyUnreadCount())).toBe(before - 1)
    const res = await firstValueFrom(svc.markAllAsRead())
    expect(res.updated).toBe(before - 1)
    expect(await firstValueFrom(svc.getMyUnreadCount())).toBe(0)
    expect((await firstValueFrom(svc.markAllAsRead())).updated).toBe(0)
  })

  it('rejects mark read of an unknown id with a 404', async () => {
    await expect(
      firstValueFrom(svc.markAsRead('missing'))
    ).rejects.toMatchObject({ status: 404 })
  })

  it('keeps a separate inbox per user', async () => {
    svc.addFor([B.id], {
      categoryCode: NOTIFICATION_CATEGORY.supportRequestNew,
      titleAr: 'ت',
      titleEn: 'only for B',
      bodyAr: 'ج',
      bodyEn: 'body'
    })
    const forA = await firstValueFrom(
      svc.getMy({ pageNumber: 1, pageSize: 100 })
    )
    expect(forA.items.some((i) => i.title === 'only for B')).toBe(false)
    userId.set(B.id)
    const forB = await firstValueFrom(svc.getMyLatest())
    expect(forB[0].title).toBe('only for B')
    expect(mockStore('notifications.' + B.id).get()).not.toBeNull()
  })

  it('addForAll reaches every mock admin', async () => {
    svc.addForAll({
      categoryCode: NOTIFICATION_CATEGORY.supportRequestNew,
      titleAr: 'ت',
      titleEn: 'for all',
      bodyAr: 'ج',
      bodyEn: 'body'
    })
    for (const admin of MOCK_ADMINS) {
      userId.set(admin.id)
      expect((await firstValueFrom(svc.getMyLatest()))[0].title).toBe('for all')
    }
  })

  it('picks the text from the current language', async () => {
    const en = (await firstValueFrom(svc.getMyLatest()))[0]
    lang.set('ar')
    const ar = (await firstValueFrom(svc.getMyLatest()))[0]
    expect(ar.id).toBe(en.id)
    expect(ar.title).not.toBe(en.title)
    expect(/[؀-ۿ]/.test(ar.title)).toBe(true)
    expect(/[؀-ۿ]/.test(en.title)).toBe(false)
  })

  it('stamps every instant with an offset', async () => {
    const page = await firstValueFrom(
      svc.getMy({ pageNumber: 1, pageSize: 50 })
    )
    for (const row of page.items) {
      expect(row.createdAt).toMatch(/\+02:00$/)
      if (row.readAt) expect(row.readAt).toMatch(/\+02:00$/)
    }
  })

  it('rejects with 401 without a session and honours the failure flags', async () => {
    userId.set(null)
    await expect(firstValueFrom(svc.getMyUnreadCount())).rejects.toMatchObject({
      status: 401
    })
    userId.set(A.id)
    localStorage.setItem('sa.mock.forbidden', 'true')
    await expect(firstValueFrom(svc.getMyLatest())).rejects.toMatchObject({
      status: 403
    })
  })
})
