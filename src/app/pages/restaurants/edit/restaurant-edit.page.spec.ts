import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { provideRouter } from '@angular/router'
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco'
import { Subject, of } from 'rxjs'
import { AuthService } from '@core/auth/auth.service'
import { LOOKUPS_API } from '@core/lookups/lookups-api'
import { LookupsStore } from '@core/lookups/lookups.store'
import {
  MAP_ADAPTER_FACTORY,
  type MapAdapter,
  type MapPoint
} from '@shared/components/zones-map/map-adapter'
import { ConfirmService } from '@shared/services/confirm.service'
import { ToasterService } from '@shared/services/toaster.service'
import { GRANTS_API } from '@pages/support-requests/support-requests-api'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { RESTAURANTS_API } from '../restaurants-api'
import { RestaurantDetailsStore } from '../restaurant-details.store'
import { RestaurantFinancialsStore } from '../restaurant-financials.store'
import {
  makeBasics,
  makeBranch,
  makeDevice,
  makeSettings
} from '../restaurants-testing'
import { EditStore } from './edit.store'
import { GRANT_EDIT_API } from './grant-edit-api'
import { RestaurantEditPageComponent } from './restaurant-edit.page'

class FakeMapAdapter implements MapAdapter {
  readonly clicked$ = new Subject<MapPoint>().asObservable()
  setView = jest.fn()
  fitBounds = jest.fn()
  drawPolygons = jest.fn()
  setMarker = jest.fn()
  moveMarker = jest.fn()
  destroy = jest.fn()
}

describe('RestaurantEditPageComponent', () => {
  let fixture: ComponentFixture<RestaurantEditPageComponent>
  const el = (): HTMLElement => fixture.nativeElement
  const text = (): string => (el().textContent ?? '').replace(/\s+/g, ' ')

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [
        RestaurantEditPageComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        RestaurantDetailsStore,
        RestaurantFinancialsStore,
        EditStore,
        LookupsStore,
        {
          provide: RESTAURANTS_API,
          useValue: {
            getDetails: () =>
              of({
                id: 'r1',
                isActive: true,
                basics: makeBasics(),
                settings: makeSettings(),
                branches: [makeBranch()],
                currentPlan: null,
                menuCounts: { items: 1, categories: 1 },
                devices: [makeDevice()]
              }),
            getFinancials: () =>
              of({
                from: '2026-11-01',
                to: '2026-11-30',
                currency: 'EGP',
                shifts: [],
                expenses: [],
                totals: { shiftCount: 0, totalSales: 0, expensesTotal: 0 },
                isTruncated: false
              })
          }
        },
        {
          provide: LOOKUPS_API,
          useValue: {
            getLookups: () =>
              of({ cuisines: [], priceRanges: [], businessTypes: [] })
          }
        },
        {
          provide: GRANTS_API,
          useValue: {
            getGrant: () =>
              of({
                id: 'g1',
                number: 12,
                message: 'Please update the hours',
                createdAt: '2026-01-09T12:00:00Z',
                expiresAt: '2099-01-16T12:00:00Z',
                status: 'InProgress',
                isUrgent: false,
                holder: { id: 'me', name: 'Me' },
                version: 1,
                restaurant: { id: 'r1', nameAr: null, nameEn: 'Diner' },
                startedAt: null,
                completedAt: null,
                permissions: {
                  canStart: false,
                  canContinue: true,
                  canTakeOver: false,
                  canComplete: true
                },
                serverNow: '2026-01-10T12:00:00Z'
              })
          }
        },
        { provide: GRANT_EDIT_API, useValue: {} },
        { provide: ConfirmService, useValue: { confirm: jest.fn() } },
        { provide: ToasterService, useValue: { warning: jest.fn() } },
        {
          provide: AuthService,
          useValue: {
            userId: signal<string | null>('me'),
            registerSessionEndHook: () => () => undefined
          }
        },
        {
          provide: MAP_ADAPTER_FACTORY,
          useValue: () => Promise.resolve(new FakeMapAdapter())
        }
      ]
    })
    fixture = TestBed.createComponent(RestaurantEditPageComponent)
    fixture.componentRef.setInput('restaurantId', 'r1')
    fixture.componentRef.setInput('grantId', 'g1')
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  })

  it('starts edit mode for the grant and shows the banner', () => {
    const edit = TestBed.inject(EditStore)
    expect(edit.phase()).toBe('editing')
    expect(edit.grantId()).toBe('g1')
    const banner = el().querySelector('app-edit-banner')
    expect(banner).not.toBeNull()
    expect(banner?.textContent).toContain('Request 12')
    expect(banner?.textContent).toContain('Diner')
    expect(banner?.textContent).toContain('Please update the hours')
  })

  it('renders the Phase 7 sections in edit mode with addressable empty slots', () => {
    const ids = Array.from(el().querySelectorAll('.re__section')).map(
      (s) => s.id
    )
    expect(ids).toEqual([
      'basics',
      'branches',
      'settings',
      'plan',
      'menu-counts',
      'devices',
      'financials'
    ])
    for (const slot of ['basics', 'settings', 'branch:b1', 'device:d1']) {
      expect(el().querySelector(`[data-edit-slot="${slot}"]`)).not.toBeNull()
    }
  })

  it('shows the forms AND the read-only values of Basics and Settings', () => {
    const basics = el().querySelector('[data-edit-slot="basics"]')!
    for (const tag of [
      'app-basics-edit',
      'app-logo-edit',
      'app-ordering-settings-edit'
    ]) {
      expect(basics.querySelector(tag)).not.toBeNull()
    }
    expect(
      el().querySelector('[data-edit-slot="settings"] app-settings-edit')
    ).not.toBeNull()
    // The read values stay visible next to the forms.
    const t = text()
    expect(t).toContain('diner.example.com')
    expect(t).toContain('A diner')
    expect(t).toContain('CurrencyEGP')
    expect(t).toContain('Tax rate14% (fixed)')
    expect(el().querySelector<HTMLInputElement>('#be-nameEn')?.value).toBe(
      'Diner'
    )
  })

  it('gives read-only reasons and no add or delete control', () => {
    expect(text()).toContain('The current plan cannot be changed here.')
    expect(text()).toContain('Menu counts cannot be changed here.')
    expect(text()).toContain('Shifts and expenses cannot be changed.')
    expect(text()).toContain('cannot be added or deleted')
    const labels = Array.from(el().querySelectorAll('button')).map((b) =>
      (b.textContent ?? '').toLowerCase()
    )
    expect(labels.some((l) => /add|delete|remove/.test(l))).toBe(false)
  })

  it('shows text, never raw keys, after a runtime language switch', async () => {
    TestBed.inject(TranslocoService).setActiveLang('ar')
    await fixture.whenStable()
    fixture.detectChanges()
    expect(text()).toContain('لا يمكن تغيير الباقة الحالية من هنا.')
    expect(text()).not.toContain('RESTAURANTS.edit.readOnly')
    TestBed.inject(TranslocoService).setActiveLang('en')
    await fixture.whenStable()
    fixture.detectChanges()
    expect(text()).toContain('The current plan cannot be changed here.')
    expect(text()).not.toContain('RESTAURANTS.edit.readOnly')
  })
})
