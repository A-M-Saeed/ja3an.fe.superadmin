import { TestBed } from '@angular/core/testing'
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  convertToParamMap
} from '@angular/router'
import { Observable, firstValueFrom, of, throwError } from 'rxjs'
import { ServerClock } from '@core/time/server-clock.service'
import { ToasterService } from '@shared/services/toaster.service'
import { GRANTS_API } from '@pages/support-requests/support-requests-api'
import type { Grant } from '@pages/support-requests/support-requests-api.types'
import { editGrantGuard } from './edit-grant.guard'

const NOW = Date.parse('2026-01-10T12:00:00Z')

function grant(over: Partial<Grant> = {}): Grant {
  return {
    id: 'g1',
    number: 1,
    message: 'm',
    createdAt: '2026-01-09T12:00:00Z',
    expiresAt: '2026-01-16T12:00:00Z',
    status: 'InProgress',
    isUrgent: false,
    holder: { id: 'me', name: 'Me' },
    version: 1,
    restaurant: { id: 'r1', nameAr: null, nameEn: 'R' },
    startedAt: null,
    completedAt: null,
    permissions: {
      canStart: false,
      canContinue: true,
      canTakeOver: false,
      canComplete: true
    },
    serverNow: new Date(NOW).toISOString(),
    ...over
  }
}

describe('editGrantGuard', () => {
  const warning = jest.fn()
  const getGrant = jest.fn()

  const run = async (restaurantId = 'r1') => {
    const route = {
      paramMap: convertToParamMap({ restaurantId, grantId: 'g1' })
    } as unknown as ActivatedRouteSnapshot
    const result = await firstValueFrom(
      TestBed.runInInjectionContext(
        () =>
          editGrantGuard(route, {} as RouterStateSnapshot) as Observable<
            boolean | UrlTree
          >
      )
    )
    return result instanceof UrlTree
      ? TestBed.inject(Router).serializeUrl(result)
      : result
  }

  beforeEach(() => {
    warning.mockReset()
    getGrant.mockReset()
    TestBed.configureTestingModule({
      providers: [
        { provide: GRANTS_API, useValue: { getGrant } },
        { provide: ToasterService, useValue: { warning } }
      ]
    })
  })

  it('allows an InProgress grant the caller can continue', async () => {
    getGrant.mockReturnValue(of(grant()))
    await expect(run()).resolves.toBe(true)
    expect(warning).not.toHaveBeenCalled()
  })

  it('redirects to the grant restaurant when restaurantId does not match', async () => {
    getGrant.mockReturnValue(of(grant()))
    await expect(run('other')).resolves.toBe('/restaurants/r1')
    expect(warning).toHaveBeenCalledWith(
      'RESTAURANTS.edit.guard.restaurantMismatch'
    )
  })

  it.each([
    ['notInProgress', { status: 'Done' as const }],
    ['notInProgress', { status: 'New' as const }],
    [
      'notHolder',
      {
        permissions: {
          canStart: false,
          canContinue: false,
          canTakeOver: true,
          canComplete: false
        }
      }
    ],
    ['expired', { status: 'Expired' as const }]
  ])('denies with %s', async (reason, over) => {
    getGrant.mockReturnValue(of(grant(over)))
    await expect(run()).resolves.toBe('/restaurants/r1')
    expect(warning).toHaveBeenCalledWith(`RESTAURANTS.edit.guard.${reason}`)
  })

  it('denies an InProgress grant that expired by the server clock', async () => {
    getGrant.mockReturnValue(of(grant({ expiresAt: '2026-01-10T11:00:00Z' })))
    await expect(run()).resolves.toBe('/restaurants/r1')
    expect(warning).toHaveBeenCalledWith('RESTAURANTS.edit.guard.expired')
    expect(TestBed.inject(ServerClock).nowMs()).toBeGreaterThan(0)
  })

  it('redirects to the requests page when the grant cannot be loaded', async () => {
    getGrant.mockReturnValue(throwError(() => ({ status: 404 })))
    await expect(run()).resolves.toBe('/support-requests')
    expect(warning).toHaveBeenCalledWith('RESTAURANTS.edit.guard.unavailable')
  })
})
