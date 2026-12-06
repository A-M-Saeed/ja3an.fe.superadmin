import { TestBed } from '@angular/core/testing'
import { of } from 'rxjs'
import { AUTH_API } from '../../auth/auth-api'
import { MOCK_ADMINS, buildMockSession } from '../../auth/mock/auth-mock.data'
import { AuthService } from '../../auth/auth.service'
import { installMockStateReset } from '../testing/reset-mock-state'
import { MockAdminService } from './mock-admin.service'

describe('MockAdminService', () => {
  installMockStateReset()

  function create() {
    TestBed.configureTestingModule({
      providers: [{ provide: AUTH_API, useValue: { login: () => of({}) } }]
    })
    return {
      auth: TestBed.inject(AuthService),
      admin: TestBed.inject(MockAdminService)
    }
  }

  it('is null without a session', () => {
    expect(create().admin.currentAdminId()).toBeNull()
  })

  it('follows the token sub after setSession', () => {
    const { auth, admin } = create()
    auth.setSession(buildMockSession(MOCK_ADMINS[1].id))
    expect(admin.currentAdminId()).toBe(MOCK_ADMINS[1].id)
    auth.setSession(buildMockSession(MOCK_ADMINS[2].id))
    expect(admin.currentAdminId()).toBe(MOCK_ADMINS[2].id)
  })

  it('persists no key of its own', () => {
    const { auth } = create()
    const before = new Set(Object.keys(localStorage))
    auth.setSession(buildMockSession(MOCK_ADMINS[0].id))
    const added = Object.keys(localStorage).filter((k) => !before.has(k))
    expect(added.length).toBeGreaterThan(0)
    expect(added.every((k) => k.startsWith('sa_'))).toBe(true)
    expect(added.some((k) => /admin/i.test(k))).toBe(false)
  })

  it('exposes only currentAdminId', () => {
    const { admin } = create()
    const publicNames = Object.keys(admin).filter(
      (k) => !['auth', 'tokens'].includes(k)
    )
    expect(publicNames).toEqual(['currentAdminId'])
    expect(Object.getOwnPropertyNames(MockAdminService.prototype)).toEqual([
      'constructor'
    ])
  })
})
