import { Injectable, inject } from '@angular/core'
import { Observable } from 'rxjs'
import { ApiFieldError } from '@core/http/api-error'
import {
  isValidLatitude,
  isValidLongitude,
  isInsideEgypt
} from '@core/geo/egypt-bounds'
import {
  CUISINES_SEED,
  PRICE_RANGES_SEED
} from '@core/lookups/mock/lookups-mock.data'
import { MockAdminService } from '@core/mocks/dev/mock-admin.service'
import { mockNow } from '@core/mocks/mock-clock'
import { mockGuard } from '@core/mocks/mock-failure-guard'
import { SA_MOCK_LATENCY, respond } from '@core/mocks/mock-latency'
import { fail, instant } from '@core/mocks/mock-responses'
import { mockStore } from '@core/mocks/mock-store'
import { OUTSIDE_BOX_BRANCH_NAME } from '@core/mocks/seed/restaurant-details-seed'
import {
  loadRestaurantDetails,
  saveRestaurantDetails
} from '@core/mocks/seed/restaurant-details-store'
import { isExpired } from '@pages/support-requests/grant-rules'
import {
  StoredGrant,
  appendChange,
  findStoredGrant
} from '@pages/support-requests/mock/grants-mock.data'
import {
  Basics,
  Branch,
  Device,
  OrderingSettings,
  RestaurantDetails,
  Settings,
  WORK_DAY_CODES,
  WorkDay
} from '../../restaurant-details.types'
import {
  BasicsRequest,
  BranchInfoRequest,
  DeliveryRequest,
  DeviceNameRequest,
  EditResponse,
  GrantEditApi,
  LocationRequest,
  LogoSection,
  OrderingSettingsRequest,
  SettingsRequest,
  WorkingHoursRequest
} from '../grant-edit-api.types'

export const MAX_LOGO_BYTES = 2 * 1024 * 1024
export const CURRENCIES: readonly string[] = ['EGP', 'USD', 'SAR']

const PHONE = /^\+\d{7,16}$/
/** Call center: digits only, 1 to 15 (empty is allowed). No `+`. */
const CALL_CENTER = /^[0-9]{1,15}$/
const HTTPS_URL = /^https:\/\/\S+$/i
const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/
const SOCIAL_KEYS = [
  'facebook',
  'instagram',
  'x',
  'youtube',
  'snapchat',
  'tiktok'
] as const
const READ_ONLY_BASICS = ['domain', 'subdomain', 'businessType'] as const

type Rec = Record<string, unknown>
type ChangeSpec = {
  area: string
  subArea: string | null
  action: string
  targetNameAr: string | null
  targetNameEn: string | null
} | null

/** What one write did: the section to return and the change entry (none for a no-op). */
interface Outcome<T> {
  section: T
  change: ChangeSpec
}

const isRec = (v: unknown): v is Rec =>
  v !== null && typeof v === 'object' && !Array.isArray(v)

/** Blank and missing values compare and store as `null`. */
const norm = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() !== '' ? v : null

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

const orderedSchedule = (rows: readonly WorkDay[]): WorkDay[] =>
  WORK_DAY_CODES.map((code) => rows.find((r) => r.day === code) as WorkDay)

/** Collects field errors, then throws one 400 `Result` body. */
class FieldErrors {
  private readonly errors: ApiFieldError[] = []

  add(code: string): void {
    if (!this.errors.some((e) => e.code === code)) {
      this.errors.push({ code, message: 'SuperAdmin.Validation.Failed' })
    }
  }

  get any(): boolean {
    return this.errors.length > 0
  }

  /**
   * Backend shape: ONE field error is `error.code` = the property name with
   * `validationErrors` = [that]; TWO OR MORE are `error.code` =
   * `AggregateError` (message "Multiple errors occurred.") with the full list.
   */
  throwIfAny(): void {
    if (this.errors.length === 1) {
      throw fail(this.errors[0].code, 400, this.errors)
    }
    if (this.errors.length > 1) {
      throw fail(
        'AggregateError',
        400,
        this.errors,
        undefined,
        'Multiple errors occurred.'
      )
    }
  }
}

/**
 * Mock of the ten edit endpoints (`SuperAdmin/Grants/{grantId}/...`). Every
 * write checks the grant first (holder is the signed-in mock admin, status
 * InProgress, not expired; never the restaurant subscription), validates the
 * body, mutates the persisted details, appends a change entry (area, who,
 * when; no values) and returns `{section, expiresAt}`.
 */
@Injectable({ providedIn: 'root' })
export class GrantEditMockService implements GrantEditApi {
  private readonly latency = inject(SA_MOCK_LATENCY)
  private readonly admin = inject(MockAdminService)

  updateBasics(
    grantId: string,
    body: BasicsRequest
  ): Observable<EditResponse<Basics>> {
    return this.run('GrantEdit.updateBasics', grantId, (details) =>
      this.applyBasics(details, body)
    )
  }

  updateOrderingSettings(
    grantId: string,
    body: OrderingSettingsRequest
  ): Observable<EditResponse<OrderingSettings>> {
    return this.run('GrantEdit.updateOrderingSettings', grantId, (details) =>
      this.applyOrdering(details, body)
    )
  }

  updateSettings(
    grantId: string,
    body: SettingsRequest
  ): Observable<EditResponse<Settings>> {
    return this.run('GrantEdit.updateSettings', grantId, (details) =>
      this.applySettings(details, body)
    )
  }

  uploadLogo(
    grantId: string,
    file: File
  ): Observable<EditResponse<LogoSection>> {
    return this.run('GrantEdit.uploadLogo', grantId, (details) =>
      this.applyLogo(details, file)
    )
  }

  updateBranchInfo(
    grantId: string,
    branchId: string,
    body: BranchInfoRequest
  ): Observable<EditResponse<Branch>> {
    return this.run('GrantEdit.updateBranchInfo', grantId, (details) =>
      this.applyBranchInfo(details, branchId, body)
    )
  }

  updateWorkingHours(
    grantId: string,
    branchId: string,
    body: WorkingHoursRequest
  ): Observable<EditResponse<Branch>> {
    return this.run('GrantEdit.updateWorkingHours', grantId, (details) =>
      this.applyWorkingHours(details, branchId, body)
    )
  }

  updateBranchLocation(
    grantId: string,
    branchId: string,
    body: LocationRequest
  ): Observable<EditResponse<Branch>> {
    return this.run('GrantEdit.updateBranchLocation', grantId, (details) =>
      this.applyLocation(details, branchId, body)
    )
  }

  updateBranchDelivery(
    grantId: string,
    branchId: string,
    body: DeliveryRequest
  ): Observable<EditResponse<Branch>> {
    return this.run('GrantEdit.updateBranchDelivery', grantId, (details) =>
      this.applyDelivery(details, branchId, body)
    )
  }

  renameDevice(
    grantId: string,
    deviceId: string,
    body: DeviceNameRequest
  ): Observable<EditResponse<Device>> {
    return this.run('GrantEdit.renameDevice', grantId, (details) =>
      this.applyRename(details, deviceId, body)
    )
  }

  deactivateDevice(
    grantId: string,
    deviceId: string
  ): Observable<EditResponse<Device>> {
    return this.run('GrantEdit.deactivateDevice', grantId, (details) =>
      this.applyDeactivate(details, deviceId)
    )
  }

  /** Guard, shared grant check, the write, persistence and the change entry. */
  private run<T>(
    call: string,
    grantId: string,
    write: (details: RestaurantDetails) => Outcome<T>
  ): Observable<EditResponse<T>> {
    return respond(() => {
      mockGuard('edit', call)
      const grant = this.requireEditable(grantId)
      const details = loadRestaurantDetails(grant.restaurantId)
      if (!details) throw fail('Grant.TargetNotFound', 404)
      const { section, change } = write(details)
      if (change) {
        saveRestaurantDetails(details)
        appendChange(grant.id, {
          kind: 'Change',
          ...change,
          actor: { ...(grant.holder as NonNullable<StoredGrant['holder']>) },
          atMs: mockNow(),
          takeOver: null
        })
      }
      return { section, expiresAt: instant(grant.expiresAtMs) }
    }, this.latency)
  }

  /** The restaurant subscription is never looked at. */
  private requireEditable(grantId: string): StoredGrant {
    const grant = findStoredGrant(grantId)
    if (!grant) throw fail('Grant.NotFound', 404)
    const times = {
      id: grant.id,
      createdAt: grant.createdAtMs,
      expiresAt: grant.expiresAtMs,
      status: grant.status
    }
    if (isExpired(times, mockNow())) throw fail('Grant.Expired', 409)
    if (grant.status !== 'InProgress') throw fail('Grant.NotInProgress', 409)
    if (!grant.holder || grant.holder.id !== this.admin.currentAdminId()) {
      throw fail('Grant.NotHolder', 403, [], {
        holder: grant.holder ? { ...grant.holder } : null,
        expiresAt: instant(grant.expiresAtMs)
      })
    }
    return grant
  }

  private branchOf(details: RestaurantDetails, branchId: string): Branch {
    const branch = details.branches.find((b) => b.id === branchId)
    if (!branch) throw fail('Grant.TargetNotFound', 404)
    return branch
  }

  private deviceOf(details: RestaurantDetails, deviceId: string): Device {
    const device = details.devices.find((d) => d.id === deviceId)
    if (!device) throw fail('Grant.TargetNotFound', 404)
    return device
  }

  private branchChange(subArea: string, branch: Branch): ChangeSpec {
    return {
      area: 'Branch',
      subArea,
      action: 'Updated',
      targetNameAr: branch.nameAr,
      targetNameEn: branch.name
    }
  }

  // Basics ----------------------------------------------------------------

  private applyBasics(
    details: RestaurantDetails,
    body: BasicsRequest
  ): Outcome<Basics> {
    const raw = body as unknown as Rec
    if (READ_ONLY_BASICS.some((k) => k in raw)) {
      throw fail('Grant.ReadOnlyField', 400)
    }
    const errors = new FieldErrors()
    const stored = details.basics
    const storedRec = stored as unknown as Rec
    const links = isRec(raw['socialLinks']) ? raw['socialLinks'] : null
    if (!links) errors.add('socialLinks')

    const sent = (key: string, from: Rec | null): string | null => {
      const v = from?.[key]
      if (v !== undefined && v !== null && typeof v !== 'string') {
        errors.add(key)
      }
      return norm(v)
    }
    const changed = (key: string, value: string | null): boolean =>
      value !== norm(storedRec[key])

    const next: Record<string, string | null> = {}
    const textKeys = [
      'nameAr',
      'nameEn',
      'descriptionAr',
      'descriptionEn',
      'callCenterNumber',
      'cuisine',
      'priceRange'
    ]
    for (const key of textKeys) next[key] = sent(key, raw)
    for (const key of SOCIAL_KEYS) next[key] = sent(key, links)

    // Only the fields whose value differs from the stored one are validated.
    const lengthOk = (v: string, min: number, max: number): boolean =>
      v.length >= min && v.length <= max
    for (const key of ['nameAr', 'nameEn']) {
      const v = next[key]
      if (changed(key, v) && v !== null && !lengthOk(v, 2, 100)) {
        errors.add(key)
      }
    }
    if (
      changed('nameAr', next['nameAr']) ||
      changed('nameEn', next['nameEn'])
    ) {
      if (next['nameAr'] === null && next['nameEn'] === null) {
        errors.add('nameAr')
        errors.add('nameEn')
      }
    }
    for (const key of ['descriptionAr', 'descriptionEn']) {
      const v = next[key]
      if (changed(key, v) && v !== null && v.length > 1000) errors.add(key)
    }
    const hotline = next['callCenterNumber']
    if (
      changed('callCenterNumber', hotline) &&
      hotline !== null &&
      !CALL_CENTER.test(hotline)
    ) {
      errors.add('callCenterNumber')
    }
    const cuisine = next['cuisine']
    if (
      changed('cuisine', cuisine) &&
      cuisine !== null &&
      !CUISINES_SEED.some((c) => c.code === cuisine)
    ) {
      errors.add('cuisine')
    }
    const price = next['priceRange']
    if (
      changed('priceRange', price) &&
      price !== null &&
      !PRICE_RANGES_SEED.some((p) => p.code === price)
    ) {
      errors.add('priceRange')
    }
    for (const key of SOCIAL_KEYS) {
      const v = next[key]
      if (
        changed(key, v) &&
        v !== null &&
        (v.length > 300 || !HTTPS_URL.test(v))
      ) {
        errors.add(key)
      }
    }
    errors.throwIfAny()

    // Full replace: unchanged values keep what is stored (legacy included).
    const target = stored as unknown as Record<string, string | null>
    for (const key of [...textKeys, ...SOCIAL_KEYS]) {
      if (changed(key, next[key])) target[key] = next[key]
    }
    return {
      section: clone(stored),
      change: {
        area: 'Basics',
        subArea: null,
        action: 'Updated',
        targetNameAr: null,
        targetNameEn: null
      }
    }
  }

  private applyOrdering(
    details: RestaurantDetails,
    body: OrderingSettingsRequest
  ): Outcome<OrderingSettings> {
    const raw = body as unknown as Rec
    const errors = new FieldErrors()
    for (const key of ['offersDelivery', 'offersPickup', 'confirmMenuOnly']) {
      if (typeof raw[key] !== 'boolean') errors.add(key)
    }
    const timing = raw['paymentTiming']
    if (timing !== 'PayLater' && timing !== 'PayFirst') {
      errors.add('paymentTiming')
    }
    const minutes = raw['payFirstHoldMinutes']
    // Required on EVERY save (also PayLater): a whole number 5..240; null,
    // missing and non-integer values are refused.
    if (
      typeof minutes !== 'number' ||
      !Number.isInteger(minutes) ||
      minutes < 5 ||
      minutes > 240
    ) {
      errors.add('payFirstHoldMinutes')
    }
    if (timing === 'PayFirst' && !details.settings.enableOnlinePayment) {
      errors.add('paymentTiming')
    }
    if (
      raw['offersDelivery'] === false &&
      raw['offersPickup'] === false &&
      raw['confirmMenuOnly'] !== true
    ) {
      errors.add('confirmMenuOnly')
    }
    errors.throwIfAny()
    const ordering = details.basics.orderingSettings
    ordering.offersDelivery = body.offersDelivery
    ordering.offersPickup = body.offersPickup
    ordering.paymentTiming = body.paymentTiming
    ordering.payFirstHoldMinutes = body.payFirstHoldMinutes
    return {
      section: clone(ordering),
      change: {
        area: 'OrderingSettings',
        subArea: null,
        action: 'Updated',
        targetNameAr: null,
        targetNameEn: null
      }
    }
  }

  // Logo and Settings -----------------------------------------------------

  private applyLogo(
    details: RestaurantDetails,
    file: File
  ): Outcome<LogoSection> {
    if (!file) throw fail('Error.Restaurant.Logo.Missing', 400)
    const type = (file.type ?? '').toLowerCase()
    const ext = (file.name ?? '').toLowerCase().split('.').pop() ?? ''
    const typeOk =
      type === ''
        ? ['jpg', 'jpeg', 'png'].includes(ext)
        : type === 'image/jpeg' || type === 'image/png'
    if (!typeOk) throw fail('Error.Restaurant.Logo.InvalidType', 400)
    if (file.size > MAX_LOGO_BYTES) {
      throw fail('Error.Restaurant.Logo.TooLarge', 400)
    }
    // Derived from the uploaded file (its name) and a counter, so the new
    // logo is visibly not the old one.
    const logoUrl = newLogoUrl(file.name ?? '', details.basics.logoUrl ?? null)
    details.basics.logoUrl = logoUrl
    return {
      section: { logoUrl },
      change: {
        area: 'Basics',
        subArea: 'Logo',
        action: 'Updated',
        targetNameAr: null,
        targetNameEn: null
      }
    }
  }

  private applySettings(
    details: RestaurantDetails,
    body: SettingsRequest
  ): Outcome<Settings> {
    // `taxRatePercent` (or anything else not listed) is never applied.
    const raw = body as unknown as Rec
    const errors = new FieldErrors()
    // An omitted `currency` means "unchanged"; a present one must be valid.
    const currencySent = raw['currency'] !== undefined
    if (
      currencySent &&
      (typeof raw['currency'] !== 'string' ||
        !CURRENCIES.includes(raw['currency']))
    ) {
      errors.add('currency')
    }
    for (const key of [
      'enableTax',
      'enableOnlinePayment',
      'enableCashOnDelivery',
      'restaurantUnderConstruction'
    ]) {
      if (typeof raw[key] !== 'boolean') errors.add(key)
    }
    if (
      raw['enableOnlinePayment'] === false &&
      details.basics.orderingSettings.paymentTiming === 'PayFirst'
    ) {
      errors.add('enableOnlinePayment')
    }
    errors.throwIfAny()
    const settings = details.settings
    if (currencySent) settings.currency = body.currency as string
    settings.enableTax = body.enableTax
    settings.enableOnlinePayment = body.enableOnlinePayment
    settings.enableCashOnDelivery = body.enableCashOnDelivery
    settings.restaurantUnderConstruction = body.restaurantUnderConstruction
    return {
      section: clone(settings),
      change: {
        area: 'Settings',
        subArea: null,
        action: 'Updated',
        targetNameAr: null,
        targetNameEn: null
      }
    }
  }

  // Branch group ----------------------------------------------------------

  private applyBranchInfo(
    details: RestaurantDetails,
    branchId: string,
    body: BranchInfoRequest
  ): Outcome<Branch> {
    // City, governorate, country, main, disabled and the three disabled
    // switches are never applied.
    const raw = body as unknown as Rec
    const errors = new FieldErrors()
    for (const key of ['nameAr', 'name']) {
      const v = raw[key]
      if (typeof v !== 'string' || v.length < 2 || v.length > 100) {
        errors.add(key)
      }
    }
    for (const key of ['addressAr', 'address']) {
      const v = raw[key]
      if (v != null && (typeof v !== 'string' || v.length > 300)) {
        errors.add(key)
      }
    }
    for (const key of ['phoneNumber', 'alternativePhoneNumber']) {
      const v = norm(raw[key])
      if (raw[key] != null && typeof raw[key] !== 'string') errors.add(key)
      else if (v !== null && !PHONE.test(v)) errors.add(key)
    }
    // The three disabled switches are accepted and ignored when sent (never
    // required, never applied); `isBusy` is still a required boolean.
    if (typeof raw['isBusy'] !== 'boolean') errors.add('isBusy')
    errors.throwIfAny()
    const branch = this.branchOf(details, branchId)
    branch.nameAr = body.nameAr
    branch.name = body.name
    branch.addressAr = norm(body.addressAr)
    branch.address = norm(body.address)
    branch.phoneNumber = norm(body.phoneNumber)
    branch.alternativePhoneNumber = norm(body.alternativePhoneNumber)
    branch.isBusy = body.isBusy
    return {
      section: clone(branch),
      change: this.branchChange('Info', branch)
    }
  }

  private applyWorkingHours(
    details: RestaurantDetails,
    branchId: string,
    body: WorkingHoursRequest
  ): Outcome<Branch> {
    const errors = new FieldErrors()
    const days = (body as unknown as Rec)?.['days']
    const rows: WorkDay[] = []
    if (!Array.isArray(days) || days.length !== 7) {
      errors.add('days')
    } else {
      const seen = new Set<string>()
      days.forEach((row: unknown, i) => {
        const r = isRec(row) ? row : {}
        const code = r['day']
        if (
          typeof code !== 'string' ||
          !(WORK_DAY_CODES as readonly string[]).includes(code) ||
          seen.has(code)
        ) {
          errors.add('days')
          return
        }
        seen.add(code)
        const from = norm(r['from'])
        const to = norm(r['to'])
        const path = `days[${i}]`
        if (typeof r['is24Hours'] !== 'boolean') {
          errors.add(`${path}.is24Hours`)
          return
        }
        if ((from === null) !== (to === null)) {
          errors.add(`${path}.${from === null ? 'from' : 'to'}`)
        } else if (r['is24Hours'] && from !== null) {
          errors.add(`${path}.from`)
        } else if (from !== null && to !== null) {
          if (!HH_MM.test(from)) errors.add(`${path}.from`)
          else if (!HH_MM.test(to)) errors.add(`${path}.to`)
          else if (from === to) errors.add(`${path}.to`)
        }
        rows.push({
          day: code as WorkDay['day'],
          from,
          to,
          is24Hours: r['is24Hours']
        })
      })
    }
    errors.throwIfAny()
    const branch = this.branchOf(details, branchId)
    branch.workSchedule = orderedSchedule(rows)
    return {
      section: clone(branch),
      change: this.branchChange('WorkingHours', branch)
    }
  }

  private applyLocation(
    details: RestaurantDetails,
    branchId: string,
    body: LocationRequest
  ): Outcome<Branch> {
    const raw = body as unknown as Rec
    const errors = new FieldErrors()
    const lat = raw['latitude']
    const lng = raw['longitude']
    if (typeof lat !== 'number' || !isValidLatitude(lat)) errors.add('latitude')
    if (typeof lng !== 'number' || !isValidLongitude(lng)) {
      errors.add('longitude')
    }
    for (const key of ['address', 'addressAr']) {
      const v = raw[key]
      if (v != null && (typeof v !== 'string' || v.length > 300)) {
        errors.add(key)
      }
    }
    errors.throwIfAny()
    const branch = this.branchOf(details, branchId)
    const point = body
    // The mock-only branch is rejected even though the browser pre-check
    // passes, so the server-side rejection is visible (stage 2 of the real
    // check, the border polygon, cannot be reproduced here).
    if (
      branch.name === OUTSIDE_BOX_BRANCH_NAME ||
      !isInsideEgypt(point.latitude, point.longitude)
    ) {
      throw fail('OutsideEgypt', 400)
    }
    branch.latitude = point.latitude
    branch.longitude = point.longitude
    branch.address = norm(point.address)
    branch.addressAr = norm(point.addressAr)
    return {
      section: clone(branch),
      change: this.branchChange('Location', branch)
    }
  }

  private applyDelivery(
    details: RestaurantDetails,
    branchId: string,
    body: DeliveryRequest
  ): Outcome<Branch> {
    const raw = body as unknown as Rec
    const errors = new FieldErrors()
    const enabled = raw['enableDeliveryAmountService']
    if (typeof enabled !== 'boolean') errors.add('enableDeliveryAmountService')
    const amount = raw['deliveryServiceAmount']
    if (
      typeof amount !== 'number' ||
      !Number.isFinite(amount) ||
      amount < 0 ||
      (enabled === true && amount <= 0)
    ) {
      errors.add('deliveryServiceAmount')
    }
    const distance = raw['maximumDeliveryDistance']
    if (
      typeof distance !== 'number' ||
      !Number.isFinite(distance) ||
      distance <= 0
    ) {
      errors.add('maximumDeliveryDistance')
    }
    errors.throwIfAny()
    const branch = this.branchOf(details, branchId)
    branch.delivery = {
      enableDeliveryAmountService: body.enableDeliveryAmountService,
      deliveryServiceAmount: body.enableDeliveryAmountService
        ? body.deliveryServiceAmount
        : 0,
      maximumDeliveryDistance: body.maximumDeliveryDistance
    }
    return {
      section: clone(branch),
      change: this.branchChange('Delivery', branch)
    }
  }

  // Device group ----------------------------------------------------------

  private applyRename(
    details: RestaurantDetails,
    deviceId: string,
    body: DeviceNameRequest
  ): Outcome<Device> {
    const name = (body as unknown as Rec)?.['name']
    const trimmed = typeof name === 'string' ? name.trim() : ''
    if (trimmed.length < 1 || trimmed.length > 60) {
      throw fail('name', 400, [
        { code: 'name', message: 'SuperAdmin.Validation.Failed' }
      ])
    }
    const device = this.deviceOf(details, deviceId)
    device.name = trimmed
    return {
      section: clone(device),
      change: {
        area: 'Device',
        subArea: null,
        action: 'Renamed',
        targetNameAr: null,
        targetNameEn: device.name
      }
    }
  }

  private applyDeactivate(
    details: RestaurantDetails,
    deviceId: string
  ): Outcome<Device> {
    const device = this.deviceOf(details, deviceId)
    // Idempotent: an already deactivated device changes nothing and logs nothing.
    if (!device.isActive) return { section: clone(device), change: null }
    device.isActive = false
    device.deactivatedAt = instant(mockNow())
    return {
      section: clone(device),
      change: {
        area: 'Device',
        subArea: null,
        action: 'Deactivated',
        targetNameAr: null,
        targetNameEn: device.name
      }
    }
  }
}

const logoCounter = mockStore<number>('logoUploads')

/** A fresh local data URI, never equal to the previous URL. */
function newLogoUrl(name: string, previous: string | null): string {
  let url = previous
  while (url === null || url === previous) {
    const n = (logoCounter.get() ?? 0) + 1
    logoCounter.set(n)
    const initial = (Array.from(name.trim())[0] ?? '?')
      .toUpperCase()
      .replace(/[<>&"']/g, '?')
    const hue = (n * 47) % 360
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96" data-upload="${n}">` +
      `<rect width="96" height="96" rx="16" fill="hsl(${hue},55%,35%)"/>` +
      `<text x="48" y="44" text-anchor="middle" dominant-baseline="central" font-family="Arial,sans-serif" font-size="44" fill="#ffffff">${initial}</text>` +
      `<text x="48" y="80" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" fill="#ffffff">#${n}</text></svg>`
    url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  }
  return url
}
