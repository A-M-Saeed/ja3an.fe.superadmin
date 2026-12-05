import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { Observable, firstValueFrom } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { MockAdminService } from '@core/mocks/dev/mock-admin.service'
import { mockStore } from '@core/mocks/mock-store'
import {
  OLD_KDS_NAME,
  OUTSIDE_BOX_BRANCH_NAME
} from '@core/mocks/seed/restaurant-details-seed'
import { loadRestaurantDetails } from '@core/mocks/seed/restaurant-details-store'
import { RESTAURANTS_SEED } from '@core/mocks/seed/restaurants-seed'
import { provideZeroLatencyMocks } from '@core/mocks/testing/mock-test-providers'
import { installMockStateReset } from '@core/mocks/testing/reset-mock-state'
import {
  GRANT_IDS,
  MOCK_ADMIN_A,
  MOCK_ADMIN_B,
  loadChanges,
  loadGrants,
  saveGrant
} from '@pages/support-requests/mock/grants-mock.data'
import { RestaurantsMockService } from '../../mock/restaurants-mock.service'
import { RestaurantDetails, WorkDay } from '../../restaurant-details.types'
import {
  toBasicsRequest,
  toBranchInfoRequest,
  toDeliveryRequest,
  toLocationRequest,
  toOrderingSettingsRequest,
  toSettingsRequest,
  toWorkingHoursRequest
} from '../grant-edit-api.mappers'
import { BasicsRequest } from '../grant-edit-api.types'
import { GrantEditMockService } from './grant-edit-mock.service'

const errorOf = async (p: Promise<unknown>): Promise<ApiError> => {
  try {
    await p
  } catch (e) {
    return e as ApiError
  }
  throw new Error('expected a failure')
}

const rid = (name: string): string =>
  RESTAURANTS_SEED.find((r) => r.nameEn === name)!.id

const fieldCodes = (e: ApiError): string[] =>
  e.validationErrors.map((v) => v.code)

describe('GrantEditMockService', () => {
  installMockStateReset()
  let svc: GrantEditMockService
  const caller = signal<string | null>(MOCK_ADMIN_A.id)

  beforeEach(() => {
    caller.set(MOCK_ADMIN_A.id)
    TestBed.configureTestingModule({
      providers: [
        provideZeroLatencyMocks(),
        { provide: MockAdminService, useValue: { currentAdminId: caller } }
      ]
    })
    svc = TestBed.inject(GrantEditMockService)
  })

  /** Points the InProgress grant held by admin A at a seeded restaurant. */
  const grantFor = (restaurant: string): string => {
    const g = loadGrants().find((x) => x.id === GRANT_IDS.inProgressA)!
    saveGrant({ ...g, restaurantId: rid(restaurant) })
    return g.id
  }
  const details = (restaurant: string): RestaurantDetails =>
    loadRestaurantDetails(rid(restaurant))!
  const basicsBody = (restaurant: string): BasicsRequest =>
    toBasicsRequest(details(restaurant).basics)
  const png = (size = 10, name = 'logo.png', type = 'image/png'): File =>
    new File([new Uint8Array(size)], name, { type })

  describe('shared grant check', () => {
    it('rejects a non-holder with 403 Grant.NotHolder and the holder', async () => {
      const id = grantFor('Falafel House')
      caller.set(MOCK_ADMIN_B.id)
      const e = await errorOf(
        firstValueFrom(svc.updateBasics(id, basicsBody('Falafel House')))
      )
      expect(e.status).toBe(403)
      expect(e.code).toBe('Grant.NotHolder')
      expect(e.holder).toEqual({ id: MOCK_ADMIN_A.id, name: MOCK_ADMIN_A.name })
    })

    it('rejects an expired grant with 409 Grant.Expired', async () => {
      const e = await errorOf(
        firstValueFrom(
          svc.updateSettings(GRANT_IDS.expired, {
            currency: 'EGP',
            enableTax: true,
            enableOnlinePayment: true,
            enableCashOnDelivery: true,
            restaurantUnderConstruction: false
          })
        )
      )
      expect(e.status).toBe(409)
      expect(e.code).toBe('Grant.Expired')
    })

    it.each([
      ['New', GRANT_IDS.new2Hours],
      ['Done', GRANT_IDS.done]
    ])('rejects a %s grant with 409 Grant.NotInProgress', async (_n, id) => {
      const e = await errorOf(
        firstValueFrom(svc.renameDevice(id, 'x', { name: 'New name' }))
      )
      expect(e.status).toBe(409)
      expect(e.code).toBe('Grant.NotInProgress')
    })

    it('answers an unknown grant with 404 Grant.NotFound', async () => {
      const e = await errorOf(
        firstValueFrom(
          svc.deactivateDevice('00000000-0000-4000-8000-0000000000ff', 'x')
        )
      )
      expect(e.status).toBe(404)
      expect(e.code).toBe('Grant.NotFound')
    })

    it('checks every write the same way', async () => {
      const id = grantFor('Falafel House')
      caller.set(MOCK_ADMIN_B.id)
      const d = details('Falafel House')
      const b = d.branches[0]
      const calls: Observable<unknown>[] = [
        svc.updateBasics(id, basicsBody('Falafel House')),
        svc.updateOrderingSettings(
          id,
          toOrderingSettingsRequest(d.basics.orderingSettings)
        ),
        svc.updateSettings(id, toSettingsRequest(d.settings)),
        svc.uploadLogo(id, png()),
        svc.updateBranchInfo(id, b.id, toBranchInfoRequest(b)),
        svc.updateWorkingHours(id, b.id, toWorkingHoursRequest(b.workSchedule)),
        svc.updateBranchLocation(id, b.id, toLocationRequest(30.05, 31.2, b)),
        svc.updateBranchDelivery(id, b.id, toDeliveryRequest(false, 0, 5000)),
        svc.renameDevice(id, 'x', { name: 'Name' }),
        svc.deactivateDevice(id, 'x')
      ]
      for (const call of calls) {
        expect((await errorOf(firstValueFrom(call))).code).toBe(
          'Grant.NotHolder'
        )
      }
    })

    it('allows an edit while the restaurant subscription is lapsed', async () => {
      const g = loadGrants().find((x) => x.id === GRANT_IDS.lapsedSubscription)!
      expect(details('Closed Cafe').currentPlan?.isPaid).toBe(false)
      saveGrant({
        ...g,
        status: 'InProgress',
        holder: { id: MOCK_ADMIN_A.id, name: MOCK_ADMIN_A.name },
        startedAtMs: g.createdAtMs
      })
      const body = basicsBody('Closed Cafe')
      body.descriptionEn = 'Updated while lapsed'
      const res = await firstValueFrom(svc.updateBasics(g.id, body))
      expect(res.section.descriptionEn).toBe('Updated while lapsed')
    })

    it('applies the sa.mock.editFail flag as a 500', async () => {
      const id = grantFor('Falafel House')
      mockStore<boolean>('editFail').set(true)
      const e = await errorOf(
        firstValueFrom(svc.updateBasics(id, basicsBody('Falafel House')))
      )
      expect(e.status).toBe(500)
    })

    it('applies the unauthenticated and forbidden flags', async () => {
      const id = grantFor('Falafel House')
      mockStore<boolean>('unauthenticated').set(true)
      expect(
        (
          await errorOf(
            firstValueFrom(svc.updateBasics(id, basicsBody('Falafel House')))
          )
        ).status
      ).toBe(401)
      mockStore<boolean>('unauthenticated').remove()
      mockStore<boolean>('forbidden').set(true)
      expect(
        (
          await errorOf(
            firstValueFrom(svc.updateBasics(id, basicsBody('Falafel House')))
          )
        ).status
      ).toBe(403)
    })
  })

  describe('Basics', () => {
    it('is a full replace: nested request, flat response, persisted', async () => {
      const id = grantFor('Falafel House')
      const body = basicsBody('Falafel House')
      expect(body.socialLinks).toBeDefined()
      body.nameEn = 'Falafel House 2'
      body.socialLinks.tiktok = 'https://tiktok.com/@falafel2'
      body.cuisine = 'LEBANESE'
      body.priceRange = '$$$$'
      const res = await firstValueFrom(svc.updateBasics(id, body))
      expect(res.section.nameEn).toBe('Falafel House 2')
      expect(res.section.tiktok).toBe('https://tiktok.com/@falafel2')
      expect(res.section.cuisine).toBe('LEBANESE')
      expect(res.section.priceRange).toBe('$$$$')
      expect('socialLinks' in res.section).toBe(false)
      expect(res.expiresAt).toMatch(/[+-]\d\d:\d\d$/)
      // A refetch of the details reflects the edit.
      const refetched = await firstValueFrom(
        TestBed.inject(RestaurantsMockService).getDetails(rid('Falafel House'))
      )
      expect(refetched.basics.nameEn).toBe('Falafel House 2')
      expect(refetched.basics.tiktok).toBe('https://tiktok.com/@falafel2')
    })

    it('never changes domain, subdomain, business type or the logo', async () => {
      const id = grantFor('Falafel House')
      const before = details('Falafel House').basics
      const body = basicsBody('Falafel House')
      body.nameEn = 'Another Name'
      const { section } = await firstValueFrom(svc.updateBasics(id, body))
      expect(section.domain).toBe(before.domain)
      expect(section.subdomain).toBe(before.subdomain)
      expect(section.businessType).toBe(before.businessType)
      expect(section.logoUrl).toBe(before.logoUrl)
    })

    it.each(['domain', 'subdomain', 'businessType'])(
      'rejects %s with 400 Grant.ReadOnlyField and saves nothing',
      async (key) => {
        const id = grantFor('Falafel House')
        const body = {
          ...basicsBody('Falafel House'),
          [key]: 'x',
          nameEn: 'Should not save'
        }
        const e = await errorOf(firstValueFrom(svc.updateBasics(id, body)))
        expect(e.status).toBe(400)
        expect(e.code).toBe('Grant.ReadOnlyField')
        expect(details('Falafel House').basics.nameEn).not.toBe(
          'Should not save'
        )
        expect(loadChanges(id).filter((c) => c.kind === 'Change')).toHaveLength(
          1
        )
      }
    )

    describe('changed fields only', () => {
      it('saves the legacy restaurant with its legacy values untouched', async () => {
        const id = grantFor('Old Cafe')
        const stored = details('Old Cafe').basics
        expect(stored.callCenterNumber).toBe('19999')
        expect(stored.facebook).toMatch(/^http:\/\//)
        expect(stored.nameEn).toBe('C')
        const body = basicsBody('Old Cafe')
        body.descriptionEn = 'A fresh description'
        const { section } = await firstValueFrom(svc.updateBasics(id, body))
        expect(section.descriptionEn).toBe('A fresh description')
        expect(section.callCenterNumber).toBe('19999')
        expect(section.facebook).toBe(stored.facebook)
        expect(section.nameEn).toBe('C')
      })

      it('rejects only the changed bad field', async () => {
        const id = grantFor('Old Cafe')
        const body = basicsBody('Old Cafe')
        body.callCenterNumber = '+1234567'
        body.socialLinks.instagram = 'http://insecure.example'
        const e = await errorOf(firstValueFrom(svc.updateBasics(id, body)))
        expect(e.status).toBe(400)
        expect(fieldCodes(e).sort()).toEqual(['callCenterNumber', 'instagram'])
      })

      it('one field error: error.code is the property name and the list holds that one', async () => {
        const id = grantFor('Old Cafe')
        const body = basicsBody('Old Cafe')
        body.callCenterNumber = '+1234567'
        const e = await errorOf(firstValueFrom(svc.updateBasics(id, body)))
        expect(e.status).toBe(400)
        expect(e.code).toBe('callCenterNumber')
        expect(fieldCodes(e)).toEqual(['callCenterNumber'])
      })

      it('two or more field errors: error.code is AggregateError with the full list', async () => {
        const id = grantFor('Old Cafe')
        const body = basicsBody('Old Cafe')
        body.callCenterNumber = '+1234567'
        body.socialLinks.instagram = 'http://insecure.example'
        const e = await errorOf(firstValueFrom(svc.updateBasics(id, body)))
        expect(e.status).toBe(400)
        expect(e.code).toBe('AggregateError')
        expect(e.message).toBe('Multiple errors occurred.')
        expect(fieldCodes(e).sort()).toEqual(['callCenterNumber', 'instagram'])
      })

      it('does not complain about the unchanged legacy fields next to a changed bad one', async () => {
        const id = grantFor('Old Cafe')
        const body = basicsBody('Old Cafe')
        body.descriptionEn = 'x'.repeat(1001)
        const e = await errorOf(firstValueFrom(svc.updateBasics(id, body)))
        expect(fieldCodes(e)).toEqual(['descriptionEn'])
      })
    })

    describe('field rules (changed fields)', () => {
      const attempt = async (
        edit: (b: BasicsRequest) => void
      ): Promise<string[]> => {
        const id = grantFor('Falafel House')
        const body = basicsBody('Falafel House')
        edit(body)
        return fieldCodes(
          await errorOf(firstValueFrom(svc.updateBasics(id, body)))
        )
      }

      it('names are 2..100 characters', async () => {
        expect(await attempt((b) => (b.nameEn = 'A'))).toEqual(['nameEn'])
        expect(await attempt((b) => (b.nameAr = 'ب'.repeat(101)))).toEqual([
          'nameAr'
        ])
      })

      it('at least one name is required when a name changed', async () => {
        const codes = await attempt((b) => {
          b.nameAr = null
          b.nameEn = null
        })
        expect(codes.sort()).toEqual(['nameAr', 'nameEn'])
      })

      it('call center is digits only, 1 to 15, or empty', async () => {
        expect(
          await attempt((b) => (b.callCenterNumber = '+201001234567'))
        ).toEqual(['callCenterNumber'])
        expect(await attempt((b) => (b.callCenterNumber = '+123456'))).toEqual([
          'callCenterNumber'
        ])
        expect(
          await attempt((b) => (b.callCenterNumber = '1234567890123456'))
        ).toEqual(['callCenterNumber'])
        for (const ok of ['0100123456', '1', '123456789012345', null]) {
          const id = grantFor('Falafel House')
          const body = basicsBody('Falafel House')
          body.callCenterNumber = ok
          const { section } = await firstValueFrom(svc.updateBasics(id, body))
          expect(section.callCenterNumber).toBe(ok)
        }
      })

      it('social links are https URLs of at most 300 characters', async () => {
        expect(
          await attempt((b) => (b.socialLinks.x = 'http://x.com/a'))
        ).toEqual(['x'])
        expect(
          await attempt(
            (b) => (b.socialLinks.youtube = 'https://y.com/' + 'a'.repeat(300))
          )
        ).toEqual(['youtube'])
      })

      it('cuisine and price range codes are checked against the Lookups seed', async () => {
        expect(await attempt((b) => (b.cuisine = 'NOT_A_CUISINE'))).toEqual([
          'cuisine'
        ])
        expect(await attempt((b) => (b.priceRange = '$$$$$'))).toEqual([
          'priceRange'
        ])
      })

      it('an empty value clears an optional field', async () => {
        const id = grantFor('Falafel House')
        const body = basicsBody('Falafel House')
        body.socialLinks.facebook = null
        body.callCenterNumber = null
        const { section } = await firstValueFrom(svc.updateBasics(id, body))
        expect(section.facebook).toBeNull()
        expect(section.callCenterNumber).toBeNull()
      })
    })

    it('accepts an unrelated change that re-sends an unknown stored cuisine code', async () => {
      const id = grantFor('Maadi Mezze')
      const body = basicsBody('Maadi Mezze')
      expect(body.cuisine).toBe('LEGACY_FUSION')
      body.descriptionAr = 'وصف جديد'
      const { section } = await firstValueFrom(svc.updateBasics(id, body))
      expect(section.cuisine).toBe('LEGACY_FUSION')
      expect(section.descriptionAr).toBe('وصف جديد')
    })
  })

  describe('OrderingSettings', () => {
    const ordering = (
      over: Partial<ReturnType<typeof toOrderingSettingsRequest>> = {}
    ) => ({
      offersDelivery: true,
      offersPickup: true,
      paymentTiming: 'PayLater' as const,
      payFirstHoldMinutes: 30,
      confirmMenuOnly: false,
      ...over
    })

    it('saves and returns the ordering section', async () => {
      const id = grantFor('Falafel House')
      const res = await firstValueFrom(
        svc.updateOrderingSettings(
          id,
          ordering({ offersPickup: false, payFirstHoldMinutes: 90 })
        )
      )
      expect(res.section).toEqual({
        offersDelivery: true,
        offersPickup: false,
        paymentTiming: 'PayLater',
        payFirstHoldMinutes: 90
      })
      expect(details('Falafel House').basics.orderingSettings).toEqual(
        res.section
      )
    })

    it.each([4, 241, 30.5, null, undefined, '30'])(
      'rejects %s hold minutes (also with PayLater)',
      async (minutes) => {
        const id = grantFor('Falafel House')
        const body = ordering({ paymentTiming: 'PayLater' })
        ;(body as unknown as Record<string, unknown>)['payFirstHoldMinutes'] =
          minutes
        const e = await errorOf(
          firstValueFrom(svc.updateOrderingSettings(id, body))
        )
        expect(e.status).toBe(400)
        expect(fieldCodes(e)).toEqual(['payFirstHoldMinutes'])
      }
    )

    it('accepts the 5 and 240 limits', async () => {
      const id = grantFor('Falafel House')
      for (const minutes of [5, 240]) {
        const res = await firstValueFrom(
          svc.updateOrderingSettings(
            id,
            ordering({ payFirstHoldMinutes: minutes })
          )
        )
        expect(res.section.payFirstHoldMinutes).toBe(minutes)
      }
    })

    it('rejects PayFirst while online payment is off', async () => {
      const id = grantFor('Falafel House')
      await firstValueFrom(
        svc.updateSettings(id, {
          ...toSettingsRequest(details('Falafel House').settings),
          enableOnlinePayment: false
        })
      )
      const e = await errorOf(
        firstValueFrom(
          svc.updateOrderingSettings(
            id,
            ordering({ paymentTiming: 'PayFirst' })
          )
        )
      )
      expect(fieldCodes(e)).toEqual(['paymentTiming'])
    })

    it('requires menu-only confirmation when both channels are off', async () => {
      const id = grantFor('Falafel House')
      const off = ordering({ offersDelivery: false, offersPickup: false })
      const e = await errorOf(
        firstValueFrom(svc.updateOrderingSettings(id, off))
      )
      expect(fieldCodes(e)).toEqual(['confirmMenuOnly'])
      const res = await firstValueFrom(
        svc.updateOrderingSettings(id, { ...off, confirmMenuOnly: true })
      )
      expect(res.section.offersDelivery).toBe(false)
      expect(res.section.offersPickup).toBe(false)
    })
  })

  describe('Logo', () => {
    it.each([
      ['png', png(10, 'a.png', 'image/png')],
      ['jpeg', png(10, 'a.jpg', 'image/jpeg')],
      ['exactly 2 MB', png(2 * 1024 * 1024, 'a.png', 'image/png')]
    ])('accepts %s', async (_n, file) => {
      const id = grantFor('Falafel House')
      const res = await firstValueFrom(svc.uploadLogo(id, file))
      expect(res.section.logoUrl).toBeTruthy()
    })

    it('rejects webp and other types with 400 Error.Restaurant.Logo.*', async () => {
      const id = grantFor('Falafel House')
      for (const file of [
        png(10, 'a.webp', 'image/webp'),
        png(10, 'a.gif', 'image/gif')
      ]) {
        const e = await errorOf(firstValueFrom(svc.uploadLogo(id, file)))
        expect(e.status).toBe(400)
        expect(e.code).toMatch(/^Error\.Restaurant\.Logo\./)
      }
    })

    it('rejects a file over 2 MB', async () => {
      const id = grantFor('Falafel House')
      const e = await errorOf(
        firstValueFrom(svc.uploadLogo(id, png(2 * 1024 * 1024 + 1)))
      )
      expect(e.status).toBe(400)
      expect(e.code).toMatch(/^Error\.Restaurant\.Logo\./)
    })

    it('returns a NEW opaque URL each time, never the old one with a query string', async () => {
      const id = grantFor('Falafel House')
      const before = details('Falafel House').basics.logoUrl ?? null
      const first = (await firstValueFrom(svc.uploadLogo(id, png()))).section
        .logoUrl
      const second = (await firstValueFrom(svc.uploadLogo(id, png()))).section
        .logoUrl
      expect(first).not.toBe(before)
      expect(second).not.toBe(first)
      for (const url of [first, second]) {
        expect(url.startsWith('data:image/svg+xml')).toBe(true)
        if (before) expect(url.startsWith(before)).toBe(false)
        expect(url).not.toContain('?v=')
      }
      expect(details('Falafel House').basics.logoUrl).toBe(second)
      // Derived from the file name and a counter: it shows in the image.
      expect(decodeURIComponent(first)).toContain('>L<')
      expect(decodeURIComponent(first)).toMatch(/>#\d+</)
    })
  })

  describe('Settings', () => {
    const settings = (over = {}) => ({
      currency: 'EGP',
      enableTax: true,
      enableOnlinePayment: true,
      enableCashOnDelivery: true,
      restaurantUnderConstruction: false,
      ...over
    })

    it.each(['EGP', 'USD', 'SAR'])('accepts the currency %s', async (c) => {
      const id = grantFor('Falafel House')
      const res = await firstValueFrom(
        svc.updateSettings(id, settings({ currency: c }))
      )
      expect(res.section.currency).toBe(c)
    })

    it('accepts a request without Currency and leaves the stored currency unchanged', async () => {
      const id = grantFor('Falafel House')
      const before = (await firstValueFrom(svc.updateSettings(id, settings())))
        .section.currency
      const noCurrency: Record<string, unknown> = settings({
        enableTax: false
      })
      delete noCurrency['currency']
      const res = await firstValueFrom(
        svc.updateSettings(id, noCurrency as never)
      )
      expect(res.section.currency).toBe(before)
      expect(res.section.enableTax).toBe(false)
    })

    it('rejects another currency', async () => {
      const id = grantFor('Falafel House')
      const e = await errorOf(
        firstValueFrom(svc.updateSettings(id, settings({ currency: 'EUR' })))
      )
      expect(fieldCodes(e)).toEqual(['currency'])
    })

    it('saves the booleans but never the tax rate', async () => {
      const id = grantFor('Falafel House')
      const res = await firstValueFrom(
        svc.updateSettings(
          id,
          settings({
            enableTax: false,
            enableCashOnDelivery: false,
            restaurantUnderConstruction: true,
            taxRatePercent: 5
          })
        )
      )
      expect(res.section.enableTax).toBe(false)
      expect(res.section.enableCashOnDelivery).toBe(false)
      expect(res.section.restaurantUnderConstruction).toBe(true)
      expect(res.section.taxRatePercent).toBe(14)
    })

    it('rejects turning online payment off while the timing is PayFirst', async () => {
      const id = grantFor('Falafel House')
      await firstValueFrom(svc.updateSettings(id, settings()))
      await firstValueFrom(
        svc.updateOrderingSettings(id, {
          offersDelivery: true,
          offersPickup: true,
          paymentTiming: 'PayFirst',
          payFirstHoldMinutes: 30,
          confirmMenuOnly: false
        })
      )
      const e = await errorOf(
        firstValueFrom(
          svc.updateSettings(id, settings({ enableOnlinePayment: false }))
        )
      )
      expect(fieldCodes(e)).toEqual(['enableOnlinePayment'])
    })
  })

  describe('branch group', () => {
    const branchOf = (restaurant: string, index = 0) =>
      details(restaurant).branches[index]

    it('Grant.TargetNotFound for a branch of another restaurant', async () => {
      const id = grantFor('Falafel House')
      const foreign = branchOf('Cairo Kebab')
      const b = branchOf('Falafel House')
      const calls = [
        svc.updateBranchInfo(id, foreign.id, toBranchInfoRequest(b)),
        svc.updateWorkingHours(
          id,
          foreign.id,
          toWorkingHoursRequest(b.workSchedule)
        ),
        svc.updateBranchLocation(
          id,
          foreign.id,
          toLocationRequest(30.05, 31.2, b)
        ),
        svc.updateBranchDelivery(
          id,
          foreign.id,
          toDeliveryRequest(false, 0, 5000)
        )
      ]
      for (const call of calls) {
        const e = await errorOf(firstValueFrom(call))
        expect(e.status).toBe(404)
        expect(e.code).toBe('Grant.TargetNotFound')
      }
    })

    describe('Info', () => {
      it('saves isBusy and names, ignores the three disabled switches, and keeps city, main and disabled', async () => {
        const id = grantFor('Falafel House')
        const before = branchOf('Falafel House')
        const body = {
          ...toBranchInfoRequest(before),
          name: 'Renamed Branch',
          isBusy: !before.isBusy,
          // sent by an old client: accepted and ignored
          isPickupDisabled: !before.isPickupDisabled,
          // never accepted
          cityName: 'Elsewhere',
          isMain: !before.isMain,
          isDisabled: true
        }
        const { section } = await firstValueFrom(
          svc.updateBranchInfo(id, before.id, body)
        )
        expect(section.name).toBe('Renamed Branch')
        expect(section.isBusy).toBe(!before.isBusy)
        expect(section.isPickupDisabled).toBe(before.isPickupDisabled)
        expect(section.cityName).toBe(before.cityName)
        expect(section.isMain).toBe(before.isMain)
        expect(section.isDisabled).toBe(false)
      })

      it('does not require the three disabled switches in the write request', async () => {
        const id = grantFor('Falafel House')
        const before = branchOf('Falafel House')
        const body = toBranchInfoRequest(before)
        expect(Object.keys(body).sort()).toEqual(
          [
            'address',
            'addressAr',
            'alternativePhoneNumber',
            'isBusy',
            'name',
            'nameAr',
            'phoneNumber'
          ].sort()
        )
        const { section } = await firstValueFrom(
          svc.updateBranchInfo(id, before.id, body)
        )
        expect(section.isOnlineOrderingDisabled).toBe(
          before.isOnlineOrderingDisabled
        )
        expect(section.isDeliveryDisabled).toBe(before.isDeliveryDisabled)
      })

      it('validates names, addresses and phones', async () => {
        const id = grantFor('Falafel House')
        const b = branchOf('Falafel House')
        const body = {
          ...toBranchInfoRequest(b),
          name: 'A',
          nameAr: 'ب'.repeat(101),
          address: 'x'.repeat(301),
          phoneNumber: '0100',
          alternativePhoneNumber: '+12'
        }
        const e = await errorOf(
          firstValueFrom(svc.updateBranchInfo(id, b.id, body))
        )
        expect(fieldCodes(e).sort()).toEqual([
          'address',
          'alternativePhoneNumber',
          'name',
          'nameAr',
          'phoneNumber'
        ])
      })
    })

    describe('WorkingHours', () => {
      const week = (over: Partial<WorkDay>[] = []): WorkDay[] =>
        (['SAT', 'SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI'] as const).map(
          (day, i) => ({
            day,
            from: '10:00',
            to: '23:00',
            is24Hours: false,
            ...over[i]
          })
        )

      it('saves 7 rows with closed, 24-hour and overnight shapes', async () => {
        const id = grantFor('Falafel House')
        const b = branchOf('Falafel House')
        const rows = week([
          {},
          { from: '18:00', to: '02:00' },
          { from: null, to: null, is24Hours: true },
          { from: null, to: null },
          {},
          {},
          {}
        ])
        const { section } = await firstValueFrom(
          svc.updateWorkingHours(id, b.id, toWorkingHoursRequest(rows))
        )
        expect(section.workSchedule.map((d) => d.day)).toEqual([
          'SAT',
          'SUN',
          'MON',
          'TUE',
          'WED',
          'THU',
          'FRI'
        ])
        expect(section.workSchedule[1]).toMatchObject({
          from: '18:00',
          to: '02:00'
        })
        expect(section.workSchedule[2]).toMatchObject({
          is24Hours: true,
          from: null,
          to: null
        })
        expect(section.workSchedule[3]).toMatchObject({
          is24Hours: false,
          from: null,
          to: null
        })
        expect(branchOf('Falafel House').workSchedule).toEqual(
          section.workSchedule
        )
      })

      const send = async (days: unknown): Promise<string[]> => {
        const id = grantFor('Falafel House')
        const b = branchOf('Falafel House')
        return fieldCodes(
          await errorOf(
            firstValueFrom(svc.updateWorkingHours(id, b.id, { days } as never))
          )
        )
      }
      const rowsOf = (over: Partial<WorkDay>[]) =>
        toWorkingHoursRequest(week(over)).days

      it('rejects other than 7 rows, a repeated day and an unknown day', async () => {
        expect(await send(rowsOf([]).slice(0, 6))).toEqual(['days'])
        const dup = rowsOf([])
        dup[6] = { ...dup[6], day: 'SAT' }
        expect(await send(dup)).toEqual(['days'])
        const unknown = rowsOf([])
        unknown[0] = { ...unknown[0], day: 'XXX' as never }
        expect(await send(unknown)).toEqual(['days'])
        expect(await send('nope')).toEqual(['days'])
      })

      it('rejects a single time, a bad time and from == to', async () => {
        expect(await send(rowsOf([{ to: null }]))).toEqual(['days[0].to'])
        expect(await send(rowsOf([{ from: '25:00' }]))).toEqual([
          'days[0].from'
        ])
        expect(
          await send(rowsOf([{}, { from: '10:00', to: '10:00' }]))
        ).toEqual(['days[1].to'])
      })

      it('rejects times on a 24-hour row', async () => {
        const days = rowsOf([])
        days[3] = { day: 'TUE', is24Hours: true, from: '10:00', to: '23:00' }
        expect(await send(days)).toEqual(['days[3].from'])
      })
    })

    describe('Location', () => {
      const place = (lat: number, lng: number) => (restaurant: string) => {
        const b = branchOf(restaurant)
        return { b, body: toLocationRequest(lat, lng, b) }
      }

      it('saves a point inside Egypt and keeps the re-sent addresses', async () => {
        const id = grantFor('Falafel House')
        const { b, body } = place(30.0444, 31.2357)('Falafel House')
        const { section } = await firstValueFrom(
          svc.updateBranchLocation(id, b.id, body)
        )
        expect(section.latitude).toBe(30.0444)
        expect(section.longitude).toBe(31.2357)
        expect(section.address).toBe(b.address)
        expect(section.addressAr).toBe(b.addressAr)
      })

      it('accepts the four edges of the box', async () => {
        const id = grantFor('Falafel House')
        const b = branchOf('Falafel House')
        for (const [lat, lng] of [
          [21.9, 24.6],
          [31.8, 37.0]
        ]) {
          const res = await firstValueFrom(
            svc.updateBranchLocation(id, b.id, toLocationRequest(lat, lng, b))
          )
          expect(res.section.latitude).toBe(lat)
        }
      })

      it.each([
        [30, 24.5999],
        [30, 37.0001],
        [21.8999, 30],
        [31.8001, 30],
        [32.8998, 24.0889]
      ])('rejects (%s, %s) with OutsideEgypt', async (lat, lng) => {
        const id = grantFor('Falafel House')
        const b = branchOf('Falafel House')
        const e = await errorOf(
          firstValueFrom(
            svc.updateBranchLocation(id, b.id, toLocationRequest(lat, lng, b))
          )
        )
        expect(e.status).toBe(400)
        expect(e.code).toBe('OutsideEgypt')
        expect(branchOf('Falafel House').latitude).toBe(b.latitude)
      })

      it('rejects out-of-range and non-finite coordinates with field errors', async () => {
        const id = grantFor('Falafel House')
        const b = branchOf('Falafel House')
        const e = await errorOf(
          firstValueFrom(
            svc.updateBranchLocation(id, b.id, toLocationRequest(91, NaN, b))
          )
        )
        expect(fieldCodes(e).sort()).toEqual(['latitude', 'longitude'])
        const e2 = await errorOf(
          firstValueFrom(
            svc.updateBranchLocation(id, b.id, toLocationRequest(30, 181, b))
          )
        )
        expect(fieldCodes(e2)).toEqual(['longitude'])
      })

      it('ALWAYS answers OutsideEgypt for the Outside Box Branch', async () => {
        const id = grantFor('Abu Ali Grill')
        const outside = details('Abu Ali Grill').branches.find(
          (x) => x.name === OUTSIDE_BOX_BRANCH_NAME
        )!
        const e = await errorOf(
          firstValueFrom(
            svc.updateBranchLocation(
              id,
              outside.id,
              toLocationRequest(30.0444, 31.2357, outside)
            )
          )
        )
        expect(e.status).toBe(400)
        expect(e.code).toBe('OutsideEgypt')
      })
    })

    describe('Delivery', () => {
      const send = (
        restaurant: string,
        enable: boolean,
        amount: number,
        distance: number
      ) => {
        const id = grantFor(restaurant)
        const b = branchOf(restaurant)
        return firstValueFrom(
          svc.updateBranchDelivery(id, b.id, {
            enableDeliveryAmountService: enable,
            deliveryServiceAmount: amount,
            maximumDeliveryDistance: distance
          })
        )
      }

      it('saves the fee and the distance in metres', async () => {
        const { section } = await send('Falafel House', true, 12.5, 7500)
        expect(section.delivery).toEqual({
          enableDeliveryAmountService: true,
          deliveryServiceAmount: 12.5,
          maximumDeliveryDistance: 7500
        })
      })

      it('stores 0 when the fee is off', async () => {
        const { section } = await send('Falafel House', false, 0, 5000)
        expect(section.delivery.deliveryServiceAmount).toBe(0)
      })

      it('requires an amount above 0 when the fee is on, never negative', async () => {
        expect(
          fieldCodes(await errorOf(send('Falafel House', true, 0, 5000)))
        ).toEqual(['deliveryServiceAmount'])
        expect(
          fieldCodes(await errorOf(send('Falafel House', false, -1, 5000)))
        ).toEqual(['deliveryServiceAmount'])
      })

      it('requires a distance above 0', async () => {
        expect(
          fieldCodes(await errorOf(send('Falafel House', false, 0, 0)))
        ).toEqual(['maximumDeliveryDistance'])
      })
    })
  })

  describe('devices', () => {
    it('renames with the trimmed name', async () => {
      const id = grantFor('Al Sham Restaurant')
      const device = details('Al Sham Restaurant').devices[0]
      const { section } = await firstValueFrom(
        svc.renameDevice(id, device.id, { name: '  Front desk  ' })
      )
      expect(section.name).toBe('Front desk')
      expect(section.id).toBe(device.id)
      expect(details('Al Sham Restaurant').devices[0].name).toBe('Front desk')
    })

    it.each(['', '   ', 'x'.repeat(61)])(
      'rejects the name %j',
      async (name) => {
        const id = grantFor('Al Sham Restaurant')
        const device = details('Al Sham Restaurant').devices[0]
        const e = await errorOf(
          firstValueFrom(svc.renameDevice(id, device.id, { name }))
        )
        expect(fieldCodes(e)).toEqual(['name'])
      }
    )

    it('Grant.TargetNotFound for a foreign device id', async () => {
      const id = grantFor('Al Sham Restaurant')
      const foreign = details('Cairo Kebab').devices[0]
      for (const call of [
        svc.renameDevice(id, foreign.id, { name: 'Name' }),
        svc.deactivateDevice(id, foreign.id)
      ]) {
        const e = await errorOf(firstValueFrom(call))
        expect(e.status).toBe(404)
        expect(e.code).toBe('Grant.TargetNotFound')
      }
    })

    it('deactivates once, sets deactivatedAt and logs one change', async () => {
      const id = grantFor('Al Sham Restaurant')
      const device = details('Al Sham Restaurant').devices.find(
        (d) => d.isActive
      )!
      const changes = loadChanges(id).length
      const { section } = await firstValueFrom(
        svc.deactivateDevice(id, device.id)
      )
      expect(section.isActive).toBe(false)
      expect(section.deactivatedAt).toBeTruthy()
      expect(loadChanges(id)).toHaveLength(changes + 1)
      expect(loadChanges(id).at(-1)).toMatchObject({
        area: 'Device',
        action: 'Deactivated'
      })
    })

    it('an already deactivated device is a harmless no-op without a change entry', async () => {
      const id = grantFor('Al Sham Restaurant')
      const old = details('Al Sham Restaurant').devices.find(
        (d) => d.name === OLD_KDS_NAME
      )!
      expect(old.isActive).toBe(false)
      const changes = loadChanges(id).length
      const { section } = await firstValueFrom(svc.deactivateDevice(id, old.id))
      expect(section.isActive).toBe(false)
      expect(section.deactivatedAt).toBe(old.deactivatedAt)
      expect(loadChanges(id)).toHaveLength(changes)
    })
  })

  describe('change entries', () => {
    const lastChange = (id: string) => loadChanges(id).at(-1)!

    it('every save appends a Change entry with area, actor and time, and no values', async () => {
      const id = grantFor('Falafel House')
      const d = details('Falafel House')
      const b = d.branches[0]
      const device = d.devices[0]
      const expectEntry = (area: string, subArea: string | null) => {
        const entry = lastChange(id)
        expect(entry).toMatchObject({
          kind: 'Change',
          area,
          subArea,
          actor: { id: MOCK_ADMIN_A.id, name: MOCK_ADMIN_A.name }
        })
        expect(entry.atMs).toBeGreaterThan(0)
        expect(Object.keys(entry).sort()).toEqual(
          [
            'action',
            'actor',
            'area',
            'atMs',
            'id',
            'kind',
            'subArea',
            'takeOver',
            'targetNameAr',
            'targetNameEn'
          ].sort()
        )
      }
      const step = async (
        call: Promise<unknown>,
        area: string,
        subArea: string | null
      ) => {
        const n = loadChanges(id).length
        await call
        expect(loadChanges(id)).toHaveLength(n + 1)
        expectEntry(area, subArea)
      }
      await step(
        firstValueFrom(svc.updateBasics(id, toBasicsRequest(d.basics))),
        'Basics',
        null
      )
      await step(
        firstValueFrom(
          svc.updateOrderingSettings(
            id,
            toOrderingSettingsRequest(d.basics.orderingSettings)
          )
        ),
        'OrderingSettings',
        null
      )
      await step(
        firstValueFrom(svc.updateSettings(id, toSettingsRequest(d.settings))),
        'Settings',
        null
      )
      await step(firstValueFrom(svc.uploadLogo(id, png())), 'Basics', 'Logo')
      await step(
        firstValueFrom(svc.updateBranchInfo(id, b.id, toBranchInfoRequest(b))),
        'Branch',
        'Info'
      )
      await step(
        firstValueFrom(
          svc.updateWorkingHours(
            id,
            b.id,
            toWorkingHoursRequest(b.workSchedule)
          )
        ),
        'Branch',
        'WorkingHours'
      )
      await step(
        firstValueFrom(
          svc.updateBranchLocation(id, b.id, toLocationRequest(30.05, 31.2, b))
        ),
        'Branch',
        'Location'
      )
      await step(
        firstValueFrom(
          svc.updateBranchDelivery(id, b.id, toDeliveryRequest(false, 0, 6000))
        ),
        'Branch',
        'Delivery'
      )
      await step(
        firstValueFrom(svc.renameDevice(id, device.id, { name: 'Renamed' })),
        'Device',
        null
      )
      expect(lastChange(id).action).toBe('Renamed')
    })

    it('a failed save appends nothing and changes nothing', async () => {
      const id = grantFor('Falafel House')
      const n = loadChanges(id).length
      const body = basicsBody('Falafel House')
      body.nameEn = 'A'
      await errorOf(firstValueFrom(svc.updateBasics(id, body)))
      expect(loadChanges(id)).toHaveLength(n)
      expect(details('Falafel House').basics.nameEn).not.toBe('A')
    })
  })
})
