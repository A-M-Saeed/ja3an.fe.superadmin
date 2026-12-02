import { WorkDay } from '../restaurant-details.types'
import {
  toBasicsRequest,
  toBranchInfoRequest,
  toDeliveryRequest,
  toDeviceNameRequest,
  toLocationRequest,
  toOrderingSettingsRequest,
  toSettingsRequest,
  toWorkingHoursRequest
} from './grant-edit-api.mappers'

describe('grant-edit-api mappers', () => {
  describe('toBasicsRequest', () => {
    const flat = {
      nameAr: 'مطعم',
      nameEn: 'Place',
      descriptionAr: null,
      descriptionEn: 'Nice',
      callCenterNumber: '+201001234567',
      cuisine: 'ITALIAN',
      priceRange: '$$',
      facebook: 'https://facebook.com/p',
      instagram: null,
      x: 'https://x.com/p',
      youtube: undefined,
      snapchat: '',
      tiktok: 'https://tiktok.com/@p'
    }

    it('nests the six links under socialLinks and sends all fields', () => {
      expect(toBasicsRequest(flat)).toEqual({
        nameAr: 'مطعم',
        nameEn: 'Place',
        descriptionAr: null,
        descriptionEn: 'Nice',
        callCenterNumber: '+201001234567',
        cuisine: 'ITALIAN',
        priceRange: '$$',
        socialLinks: {
          facebook: 'https://facebook.com/p',
          instagram: null,
          x: 'https://x.com/p',
          youtube: null,
          snapchat: null,
          tiktok: 'https://tiktok.com/@p'
        }
      })
    })

    it('sends codes and never a read-only member', () => {
      const body = toBasicsRequest({
        ...flat,
        domain: 'a.com',
        subdomain: 'a',
        businessType: 'Cafe',
        logoUrl: 'data:x'
      } as never) as unknown as Record<string, unknown>
      for (const key of ['domain', 'subdomain', 'businessType', 'logoUrl']) {
        expect(key in body).toBe(false)
      }
      expect('facebook' in body).toBe(false)
    })

    it('turns blank values into null', () => {
      const body = toBasicsRequest({ nameEn: '   ', cuisine: '' })
      expect(body.nameEn).toBeNull()
      expect(body.cuisine).toBeNull()
      expect(body.nameAr).toBeNull()
    })
  })

  describe('toOrderingSettingsRequest', () => {
    const base = {
      offersDelivery: true,
      offersPickup: false,
      paymentTiming: 'PayFirst' as const,
      payFirstHoldMinutes: 45
    }

    it('sends the five members; confirmMenuOnly false with a channel on', () => {
      expect(toOrderingSettingsRequest(base, true)).toEqual({
        ...base,
        confirmMenuOnly: false
      })
    })

    it('confirmMenuOnly follows the confirmation when both channels are off', () => {
      const off = { ...base, offersDelivery: false }
      expect(toOrderingSettingsRequest(off, true).confirmMenuOnly).toBe(true)
      expect(toOrderingSettingsRequest(off).confirmMenuOnly).toBe(false)
    })
  })

  it('toSettingsRequest never sends the tax rate', () => {
    const body = toSettingsRequest({
      currency: 'USD',
      enableTax: true,
      taxRatePercent: 14,
      enableOnlinePayment: false,
      enableCashOnDelivery: true,
      restaurantUnderConstruction: false
    })
    expect(body).toEqual({
      currency: 'USD',
      enableTax: true,
      enableOnlinePayment: false,
      enableCashOnDelivery: true,
      restaurantUnderConstruction: false
    })
    expect('taxRatePercent' in body).toBe(false)
  })

  it('toSettingsRequest omits the currency key when none is chosen', () => {
    const base = {
      enableTax: true,
      taxRatePercent: 14,
      enableOnlinePayment: false,
      enableCashOnDelivery: true,
      restaurantUnderConstruction: false
    }
    for (const currency of ['', null, undefined]) {
      const body = toSettingsRequest({
        ...base,
        currency: currency as unknown as string
      })
      expect('currency' in body).toBe(false)
    }
  })

  it('toBranchInfoRequest always sends the four flags and no read-only member', () => {
    const body = toBranchInfoRequest({
      nameAr: 'فرع',
      name: 'Branch',
      addressAr: '',
      address: 'Street',
      phoneNumber: '+20100000000',
      alternativePhoneNumber: undefined,
      isOnlineOrderingDisabled: false,
      isPickupDisabled: true,
      isDeliveryDisabled: false,
      isBusy: false,
      cityName: 'Cairo',
      isMain: true,
      isDisabled: false
    } as never) as unknown as Record<string, unknown>
    expect(body).toEqual({
      nameAr: 'فرع',
      name: 'Branch',
      addressAr: null,
      address: 'Street',
      phoneNumber: '+20100000000',
      alternativePhoneNumber: null,
      isOnlineOrderingDisabled: false,
      isPickupDisabled: true,
      isDeliveryDisabled: false,
      isBusy: false
    })
  })

  describe('toWorkingHoursRequest', () => {
    const row = (
      day: WorkDay['day'],
      over: Partial<WorkDay> = {}
    ): WorkDay => ({
      day,
      from: '10:00',
      to: '22:00',
      is24Hours: false,
      ...over
    })

    it('always sends 7 rows in SAT..FRI order', () => {
      const { days } = toWorkingHoursRequest([
        row('FRI', { from: null, to: null }),
        row('SAT'),
        row('SUN', { from: '18:00', to: '02:00' }),
        row('TUE', { is24Hours: true })
      ])
      expect(days.map((d) => d.day)).toEqual([
        'SAT',
        'SUN',
        'MON',
        'TUE',
        'WED',
        'THU',
        'FRI'
      ])
      expect(days[1]).toEqual({
        day: 'SUN',
        is24Hours: false,
        from: '18:00',
        to: '02:00'
      })
      expect(days[3]).toEqual({
        day: 'TUE',
        is24Hours: true,
        from: null,
        to: null
      })
      expect(days[2]).toEqual({
        day: 'MON',
        is24Hours: false,
        from: null,
        to: null
      })
      expect(days[6]).toEqual({
        day: 'FRI',
        is24Hours: false,
        from: null,
        to: null
      })
    })
  })

  it('toLocationRequest re-sends the current addresses with the new point', () => {
    expect(
      toLocationRequest(30.1, 31.2, { address: 'Street', addressAr: null })
    ).toEqual({
      latitude: 30.1,
      longitude: 31.2,
      address: 'Street',
      addressAr: null
    })
  })

  it('toDeliveryRequest takes metres and sends 0 when the fee is off', () => {
    expect(toDeliveryRequest(true, 12, 7500)).toEqual({
      enableDeliveryAmountService: true,
      deliveryServiceAmount: 12,
      maximumDeliveryDistance: 7500
    })
    expect(toDeliveryRequest(false, 12, 7500)).toEqual({
      enableDeliveryAmountService: false,
      deliveryServiceAmount: 0,
      maximumDeliveryDistance: 7500
    })
  })

  it('toDeviceNameRequest trims the name', () => {
    expect(toDeviceNameRequest('  POS 1 ')).toEqual({ name: 'POS 1' })
  })

  it('trims every text of the basics request', () => {
    const body = toBasicsRequest({
      nameAr: ' س ',
      nameEn: ' Place ',
      descriptionEn: ' d ',
      callCenterNumber: ' +201001234567 ',
      facebook: ' https://f.com ',
      cuisine: 'x',
      priceRange: '$'
    } as never)
    expect(body.nameEn).toBe('Place')
    expect(body.nameAr).toBe('س')
    expect(body.descriptionEn).toBe('d')
    expect(body.callCenterNumber).toBe('+201001234567')
    expect(body.socialLinks.facebook).toBe('https://f.com')
  })
})
