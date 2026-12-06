import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco'
import { Observable, of, throwError } from 'rxjs'
import { AuthService } from '@core/auth/auth.service'
import { ApiError } from '@core/http/api-error'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { PasswordResetService } from '../password-reset.service'
import { USER_ACCOUNTS_API } from '../user-accounts-api'
import { OwnerDetails, UserAccountsApi } from '../user-accounts-api.types'
import { USERS_API } from '../users-api'
import { UsersApi, UsersPage } from '../users-api.types'
import { OwnerDetailsPageComponent } from './owner-details.page'
import { OwnerDetailsStore } from './owner-details.store'

const OWNER: OwnerDetails = {
  id: 'o1',
  name: 'Mona Ali',
  email: 'mona@example.com',
  roles: ['RestaurantOwner'],
  restaurants: [
    {
      id: 'r1',
      nameEn: 'Nile Pizza',
      nameAr: 'بيتزا النيل',
      isActive: true,
      isPaid: true
    },
    { id: 'r2', nameEn: 'Delta Dates', isActive: false, isPaid: false }
  ],
  signUpDate: '2026-03-04T10:00:00+02:00',
  isBlocked: true
}

const STAFF: UsersPage = {
  items: [
    {
      id: 's1',
      name: 'Hana',
      email: 'hana@example.com',
      roles: ['RestaurantCashier'],
      restaurantId: 'r1',
      restaurantNameEn: 'Nile Pizza',
      signUpDate: '2026-04-01T10:00:00+02:00',
      isBlocked: false
    }
  ],
  pageNumber: 1,
  pageSize: 20,
  totalCount: 1
}

const TWO_STAFF: UsersPage = {
  ...STAFF,
  items: [
    ...STAFF.items,
    { ...STAFF.items[0], id: 's2', name: 'Omar', email: 'o@example.com' }
  ],
  totalCount: 2
}

describe('OwnerDetailsPageComponent', () => {
  let fixture: ComponentFixture<OwnerDetailsPageComponent>
  const el = (): HTMLElement => fixture.nativeElement
  const inFlightId = signal<string | null>(null)
  const reset = {
    busy: signal(false),
    inFlightId,
    isInFlight: jest.fn((id: string) => inFlightId() === id),
    reset: jest.fn().mockResolvedValue('done')
  }

  async function render(
    opts: {
      roles?: string[]
      getOwner?: () => Observable<OwnerDetails>
      search?: () => Observable<UsersPage>
      userId?: string
      permissions?: string[]
    } = {}
  ): Promise<void> {
    const accounts: Partial<UserAccountsApi> = {
      getOwner: opts.getOwner ?? (() => of(OWNER))
    }
    const users: Partial<UsersApi> = {
      search: opts.search ?? (() => of(STAFF))
    }
    TestBed.configureTestingModule({
      imports: [
        OwnerDetailsPageComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        provideNoopAnimations(),
        OwnerDetailsStore,
        { provide: USER_ACCOUNTS_API, useValue: accounts },
        { provide: USERS_API, useValue: users },
        { provide: PasswordResetService, useValue: reset },
        {
          provide: AuthService,
          useValue: {
            roles: signal(opts.roles ?? ['SystemSupport']),
            permissions: signal(
              opts.permissions ?? [
                'PlatformAdministration',
                'ManagePlatformUsers'
              ]
            ),
            userId: signal(opts.userId ?? 'me')
          }
        }
      ]
    })
    fixture = TestBed.createComponent(OwnerDetailsPageComponent)
    fixture.componentRef.setInput('ownerId', 'o1')
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  beforeEach(() => {
    reset.busy.set(false)
    reset.inFlightId.set(null)
    reset.reset.mockClear()
  })

  it('shows all his info: name, email, role, status, sign-up date', async () => {
    await render()
    const text = el().textContent ?? ''
    expect(el().querySelector('h1')?.textContent?.trim()).toBe('Mona Ali')
    expect(text).toContain('mona@example.com')
    expect(text).toContain('Restaurant owner')
    expect(text).toContain('Blocked')
    expect(text).toContain('04/03/2026')
  })

  it('lists every restaurant he owns with plan and inactive tag', async () => {
    await render()
    const items = Array.from(el().querySelectorAll('.od__restaurant')).map(
      (n) => n.textContent?.replace(/\s+/g, ' ').trim()
    )
    expect(items).toEqual(['Nile Pizza Paid', 'Delta Dates Free Inactive'])
  })

  it('lists the staff under him in a paged table without contact data', async () => {
    await render()
    const headers = Array.from(el().querySelectorAll('th')).map((n) =>
      n.textContent?.trim()
    )
    expect(headers).toEqual([
      'Name',
      'Email',
      'Role',
      'Restaurant',
      'Sign-up date',
      'Status',
      'Actions'
    ])
    const cells = Array.from(el().querySelectorAll('tbody td')).map((n) =>
      n.textContent?.trim()
    )
    expect(cells.slice(0, 3)).toEqual([
      'Hana',
      'hana@example.com',
      'Restaurant cashier'
    ])
    expect(el().querySelector('app-paginator')).not.toBeNull()
    expect(el().textContent).not.toMatch(/phone|mobile/i)
  })

  it('shows Reset password to SystemSupport and calls the shared service', async () => {
    await render({ roles: ['SystemSupport'] })
    const button = el().querySelector<HTMLButtonElement>('.od__actions button')!
    expect(button.textContent).toContain('Reset password')
    button.click()
    expect(reset.reset).toHaveBeenCalledWith('o1', 'Mona Ali')
  })

  it('disables Reset password while any reset is in flight', async () => {
    reset.busy.set(true)
    await render()
    expect(
      el().querySelector<HTMLButtonElement>('.od__actions button')!.disabled
    ).toBe(true)
  })

  it('shows a Reset password button on each staff row and names the member', async () => {
    await render({ search: () => of(TWO_STAFF) })
    const buttons = el().querySelectorAll<HTMLButtonElement>(
      '.od__reset-staff button'
    )
    expect(buttons).toHaveLength(2)
    buttons[1].click()
    expect(reset.reset).toHaveBeenCalledWith('s2', 'Omar')
  })

  it('disables only the staff row whose reset is running', async () => {
    reset.inFlightId.set('s1')
    await render({ search: () => of(TWO_STAFF) })
    const buttons = el().querySelectorAll<HTMLButtonElement>(
      '.od__reset-staff button'
    )
    expect(buttons[0].disabled).toBe(true)
    expect(buttons[1].disabled).toBe(false)
  })

  it('has no Reset button at all without ManagePlatformUsers', async () => {
    await render({
      permissions: ['PlatformAdministration'],
      search: () => of(TWO_STAFF)
    })
    expect(el().querySelector('.od__actions')).toBeNull()
    expect(el().querySelector('.od__reset-staff')).toBeNull()
  })

  it('has no staff Reset button for a non platform viewer', async () => {
    await render({ roles: ['RestaurantOwner'] })
    expect(el().querySelector('.od__reset-staff')).toBeNull()
  })

  it("has no Reset button on the viewer's own staff row", async () => {
    await render({
      roles: ['SystemAdmin'],
      userId: 's1',
      search: () => of(TWO_STAFF)
    })
    expect(el().querySelectorAll('.od__reset-staff')).toHaveLength(1)
  })

  it('hides Reset password when the viewer is the owner himself', async () => {
    await render({ userId: 'o1' })
    expect(el().querySelector('.od__actions')).toBeNull()
  })

  it('hides Reset password from a non platform role', async () => {
    await render({ roles: ['RestaurantOwner'] })
    expect(el().querySelector('.od__actions')).toBeNull()
  })

  it('shows not found for an unknown owner and no staff table', async () => {
    await render({
      getOwner: () =>
        throwError(
          () => new ApiError({ status: 404, code: 'SuperAdmin.Users.NotFound' })
        )
    })
    expect(el().textContent).toContain('This owner was not found.')
    expect(el().querySelector('p-table')).toBeNull()
  })

  it('shows an error with Retry for the owner and keeps the staff table', async () => {
    let fail = true
    await render({
      getOwner: () =>
        fail
          ? throwError(() => new ApiError({ status: 500, code: 'Server' }))
          : of(OWNER)
    })
    expect(el().querySelector('[role="alert"]')).not.toBeNull()
    expect(el().querySelector('p-table')).not.toBeNull()
    fail = false
    el().querySelector<HTMLButtonElement>('app-list-state button')!.click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(el().querySelector('h1')?.textContent?.trim()).toBe('Mona Ali')
  })

  it('shows the empty staff state', async () => {
    await render({ search: () => of({ ...STAFF, items: [], totalCount: 0 }) })
    expect(el().textContent).toContain('This owner has no staff.')
  })

  it('uses Arabic restaurant names in Arabic', async () => {
    await render()
    TestBed.inject(TranslocoService).setActiveLang('ar')
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(el().querySelector('.od__restaurant-name')?.textContent).toContain(
      'بيتزا النيل'
    )
  })
})
