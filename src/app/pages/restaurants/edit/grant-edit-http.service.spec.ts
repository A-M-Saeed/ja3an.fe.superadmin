import { HttpTestingController } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { KEEP_HTTP_ERROR, SKIP_RETRY } from '@core/http/http-context'
import { toBasicsRequest } from './grant-edit-api.mappers'
import { GrantEditHttpService } from './grant-edit-http.service'

const GRANT = 'g-1111'
const RESTAURANT = 'r-9999'

const ok = <T>(value: T) => ({
  value,
  isSuccess: true,
  isFailure: false,
  error: {},
  validationErrors: [],
  hasValidationErrors: false
})

describe('GrantEditHttpService', () => {
  let svc: GrantEditHttpService
  let http: HttpTestingController

  beforeEach(() => {
    svc = TestBed.inject(GrantEditHttpService)
    http = TestBed.inject(HttpTestingController)
  })
  afterEach(() => http.verify())

  const expectUrl = (suffix: string) =>
    http.expectOne((r) => r.url.endsWith(suffix))

  const location = {
    latitude: 30,
    longitude: 31,
    address: 'a',
    addressAr: 'ع'
  }
  const delivery = {
    enableDeliveryAmountService: true,
    deliveryServiceAmount: 10,
    maximumDeliveryDistance: 5000
  }
  const info = {
    nameAr: 'فرع',
    name: 'Branch',
    addressAr: null,
    address: null,
    phoneNumber: null,
    alternativePhoneNumber: null,
    isOnlineOrderingDisabled: false,
    isPickupDisabled: false,
    isDeliveryDisabled: false,
    isBusy: false
  }
  const settings = {
    currency: 'EGP',
    enableTax: true,
    enableOnlinePayment: true,
    enableCashOnDelivery: true,
    restaurantUnderConstruction: false
  }
  const file = new File(['x'], 'logo.png', { type: 'image/png' })

  const cases: [string, string, string, () => unknown][] = [
    [
      'updateBasics',
      'PUT',
      `SuperAdmin/Grants/${GRANT}/Restaurant/Basics`,
      () => svc.updateBasics(GRANT, toBasicsRequest({}))
    ],
    [
      'updateOrderingSettings',
      'PUT',
      `SuperAdmin/Grants/${GRANT}/Restaurant/OrderingSettings`,
      () =>
        svc.updateOrderingSettings(GRANT, {
          offersDelivery: true,
          offersPickup: true,
          paymentTiming: 'PayLater',
          payFirstHoldMinutes: 30,
          confirmMenuOnly: false
        })
    ],
    [
      'updateSettings',
      'PUT',
      `SuperAdmin/Grants/${GRANT}/Restaurant/Settings`,
      () => svc.updateSettings(GRANT, settings)
    ],
    [
      'uploadLogo',
      'POST',
      `SuperAdmin/Grants/${GRANT}/Restaurant/Logo`,
      () => svc.uploadLogo(GRANT, file)
    ],
    [
      'updateBranchInfo',
      'PUT',
      `SuperAdmin/Grants/${GRANT}/Branches/b-1/Info`,
      () => svc.updateBranchInfo(GRANT, 'b-1', info)
    ],
    [
      'updateWorkingHours',
      'PUT',
      `SuperAdmin/Grants/${GRANT}/Branches/b-1/WorkingHours`,
      () => svc.updateWorkingHours(GRANT, 'b-1', { days: [] })
    ],
    [
      'updateBranchLocation',
      'PUT',
      `SuperAdmin/Grants/${GRANT}/Branches/b-1/Location`,
      () => svc.updateBranchLocation(GRANT, 'b-1', location)
    ],
    [
      'updateBranchDelivery',
      'PUT',
      `SuperAdmin/Grants/${GRANT}/Branches/b-1/Delivery`,
      () => svc.updateBranchDelivery(GRANT, 'b-1', delivery)
    ],
    [
      'renameDevice',
      'PUT',
      `SuperAdmin/Grants/${GRANT}/Devices/d-1/Name`,
      () => svc.renameDevice(GRANT, 'd-1', { name: 'POS' })
    ],
    [
      'deactivateDevice',
      'POST',
      `SuperAdmin/Grants/${GRANT}/Devices/d-1/Deactivate`,
      () => svc.deactivateDevice(GRANT, 'd-1')
    ]
  ]

  it.each(cases)(
    '%s uses %s %s, keeps the error, never retries',
    async (_name, method, path, call) => {
      const promise = firstValueFrom(
        call() as ReturnType<GrantEditHttpService['updateSettings']>
      )
      const req = expectUrl(path)
      expect(req.request.method).toBe(method)
      expect(req.request.url).toContain(GRANT)
      expect(req.request.url).not.toContain(RESTAURANT)
      expect(req.request.url).not.toMatch(/\/Restaurants\//)
      expect(req.request.context.get(KEEP_HTTP_ERROR)).toBe(true)
      expect(req.request.context.get(SKIP_RETRY)).toBe(true)
      expect(req.request.headers.has('Idempotency-Key')).toBe(false)
      req.flush(
        ok({ section: { a: 1 }, expiresAt: '2026-12-04T12:00:00+00:00' })
      )
      expect(await promise).toEqual({
        section: { a: 1 },
        expiresAt: '2026-12-04T12:00:00+00:00'
      })
    }
  )

  it('the Basics PUT body nests socialLinks and sends codes, flat otherwise', () => {
    svc
      .updateBasics(
        GRANT,
        toBasicsRequest({
          nameEn: 'Name',
          cuisine: 'LEBANESE',
          priceRange: '$$',
          facebook: 'https://facebook.com/x',
          tiktok: 'https://tiktok.com/@x'
        })
      )
      .subscribe()
    const body = expectUrl('Restaurant/Basics').request.body as Record<
      string,
      unknown
    >
    expect(body['cuisine']).toBe('LEBANESE')
    expect(body['priceRange']).toBe('$$')
    expect(body['socialLinks']).toEqual({
      facebook: 'https://facebook.com/x',
      instagram: null,
      x: null,
      youtube: null,
      snapchat: null,
      tiktok: 'https://tiktok.com/@x'
    })
    expect('facebook' in body).toBe(false)
    for (const key of ['domain', 'subdomain', 'businessType', 'restaurantId']) {
      expect(key in body).toBe(false)
    }
  })

  it('the logo upload is multipart with a single file part', () => {
    svc.uploadLogo(GRANT, file).subscribe()
    const body = expectUrl('Restaurant/Logo').request.body as FormData
    expect(body).toBeInstanceOf(FormData)
    expect((body.get('file') as File).name).toBe('logo.png')
    expect([...body.keys()]).toEqual(['file'])
  })

  it('the Deactivate POST sends an empty object', () => {
    svc.deactivateDevice(GRANT, 'd-1').subscribe()
    expect(expectUrl('Deactivate').request.body).toEqual({})
  })

  it('keeps the holder on Grant.NotHolder', async () => {
    const promise = firstValueFrom(svc.deactivateDevice(GRANT, 'd-1')).catch(
      (e: unknown) => e as ApiError
    )
    expectUrl('Deactivate').flush(
      {
        value: { holder: { id: 'h2', name: 'Two' } },
        isSuccess: false,
        isFailure: true,
        error: { code: 'Grant.NotHolder', message: '' },
        validationErrors: [],
        hasValidationErrors: false
      },
      { status: 403, statusText: 'Forbidden' }
    )
    const e = (await promise) as ApiError
    expect(e).toBeInstanceOf(ApiError)
    expect(e.status).toBe(403)
    expect(e.code).toBe('Grant.NotHolder')
    expect(e.holder).toEqual({ id: 'h2', name: 'Two' })
  })

  it('maps a 5xx to an ApiError', async () => {
    const promise = firstValueFrom(svc.updateSettings(GRANT, settings)).catch(
      (e: unknown) => e as ApiError
    )
    expectUrl('Restaurant/Settings').flush(
      { title: 'boom' },
      { status: 500, statusText: 'Server Error' }
    )
    const e = (await promise) as ApiError
    expect(e).toBeInstanceOf(ApiError)
    expect(e.status).toBe(500)
  })
})
