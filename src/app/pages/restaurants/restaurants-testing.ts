import { Type } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import ar from '../../../assets/i18n/ar.json'
import en from '../../../assets/i18n/en.json'
import type {
  Basics,
  Branch,
  Device,
  Settings
} from './restaurant-details.types'

/** Test helpers for the restaurant component specs (not part of the app). */

export async function setupComponent<T>(
  component: Type<T>,
  providers: unknown[] = [],
  lang: 'en' | 'ar' = 'en'
): Promise<ComponentFixture<T>> {
  await TestBed.configureTestingModule({
    imports: [
      component,
      TranslocoTestingModule.forRoot({
        langs: { en, ar },
        translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: lang }
      })
    ],
    providers: providers as never[]
  }).compileComponents()
  return TestBed.createComponent(component)
}

export async function render<T>(
  fixture: ComponentFixture<T>,
  inputs: Record<string, unknown>
): Promise<void> {
  for (const [k, v] of Object.entries(inputs)) {
    fixture.componentRef.setInput(k, v)
  }
  fixture.detectChanges()
  await fixture.whenStable()
  fixture.detectChanges()
}

/** True when the element has any form control or button. */
export function hasEditingControl(el: HTMLElement): boolean {
  return (
    el.querySelector('input, select, textarea, button, [contenteditable]') !==
    null
  )
}

/** Visible text with a space between elements (innerText is not in jsdom). */
export const text = (el: HTMLElement): string =>
  el.innerHTML
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

export function makeBasics(over: Partial<Basics> = {}): Basics {
  return {
    nameAr: 'مطعم',
    nameEn: 'Diner',
    descriptionAr: 'وصف',
    descriptionEn: 'A diner',
    logoUrl: 'https://cdn.example.com/logo.png?v=1',
    callCenterNumber: '19999',
    facebook: 'http://facebook.com/diner',
    instagram: 'insta_handle',
    x: null,
    youtube: null,
    snapchat: null,
    tiktok: null,
    cuisine: 'italian',
    priceRange: '$$',
    businessType: 'Restaurant',
    domain: 'diner.example.com',
    subdomain: 'diner',
    orderingSettings: {
      offersDelivery: true,
      offersPickup: false,
      paymentTiming: 'PayFirst',
      payFirstHoldMinutes: 45
    },
    ...over
  }
}

export function makeSettings(over: Partial<Settings> = {}): Settings {
  return {
    currency: 'EGP',
    enableTax: true,
    taxRatePercent: 14,
    enableOnlinePayment: true,
    enableCashOnDelivery: false,
    restaurantUnderConstruction: true,
    ...over
  }
}

export function makeBranch(over: Partial<Branch> = {}): Branch {
  return {
    id: 'b1',
    nameAr: 'الفرع الرئيسي',
    name: 'Main branch',
    address: '1 Nile St',
    addressAr: 'شارع النيل',
    phoneNumber: '0100000000',
    alternativePhoneNumber: null,
    cityName: 'Cairo',
    cityNameAr: 'القاهرة',
    governerateName: 'Cairo Gov',
    governerateNameAr: 'محافظة القاهرة',
    countryName: 'Egypt',
    countryNameAr: 'مصر',
    isMain: true,
    isDisabled: false,
    isOnlineOrderingDisabled: false,
    isPickupDisabled: true,
    isDeliveryDisabled: false,
    isBusy: false,
    latitude: 30.05,
    longitude: 31.23,
    workSchedule: [],
    delivery: {
      enableDeliveryAmountService: true,
      deliveryServiceAmount: 15,
      maximumDeliveryDistance: 8000
    },
    deliveryZones: [],
    ...over
  }
}

export function makeDevice(over: Partial<Device> = {}): Device {
  return {
    id: 'd1',
    name: 'Front POS',
    appType: 'Pos',
    deviceType: 'Pc',
    model: 'Dell 5',
    os: 'Windows',
    osVersion: '11',
    appVersion: '2.4.1',
    lastSeenAt: '2026-11-29T10:05:00+02:00',
    isActive: true,
    activatedAt: '2026-01-01T08:00:00+02:00',
    deactivatedAt: null,
    ...over
  }
}
