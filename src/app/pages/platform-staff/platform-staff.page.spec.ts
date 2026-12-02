import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { of } from 'rxjs'
import { AuthService } from '@core/auth/auth.service'
import { mockPermissionsForRole } from '@core/auth/user-admin-rules'
import ar from '../../../assets/i18n/ar.json'
import en from '../../../assets/i18n/en.json'
import { ConfirmService } from '@shared/services/confirm.service'
import { ToasterService } from '@shared/services/toaster.service'
import { USERS_API } from '../users/users-api'
import { UserRow, UsersApi, UsersPage } from '../users/users-api.types'
import { PlatformStaffPageComponent } from './platform-staff.page'
import { PlatformStaffStore } from './platform-staff.store'

const row = (
  id: string,
  role: string,
  over: Partial<UserRow> = {}
): UserRow => ({
  id,
  name: `User ${id}`,
  email: `${id}@example.com`,
  roles: [role],
  signUpDate: '2026-03-04T10:00:00+02:00',
  isBlocked: false,
  ...over
})

const PAGE: UsersPage = {
  items: [
    row('me', 'SystemOwner'),
    row('p2', 'SystemAdmin', { isBlocked: true }),
    row('p3', 'SystemSupport')
  ],
  pageNumber: 1,
  pageSize: 20,
  totalCount: 3
}

describe('PlatformStaffPageComponent', () => {
  let fixture: ComponentFixture<PlatformStaffPageComponent>
  const el = (): HTMLElement => fixture.nativeElement
  const rowEl = (i: number): HTMLElement =>
    el().querySelectorAll<HTMLElement>('tbody tr')[i]

  async function render(role: string, permissions: string[]): Promise<void> {
    const users: Partial<UsersApi> = { search: () => of(PAGE) }
    TestBed.configureTestingModule({
      imports: [
        PlatformStaffPageComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        provideNoopAnimations(),
        PlatformStaffStore,
        { provide: USERS_API, useValue: users },
        { provide: ConfirmService, useValue: { confirm: jest.fn() } },
        {
          provide: ToasterService,
          useValue: { success: jest.fn(), error: jest.fn() }
        },
        {
          provide: AuthService,
          useValue: {
            roles: signal([role]),
            permissions: signal(permissions),
            userId: signal('me')
          }
        }
      ]
    })
    fixture = TestBed.createComponent(PlatformStaffPageComponent)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  it('lists name, email, role, status, and sign-up date', async () => {
    await render('SystemAdmin', ['PlatformAdministration'])
    const headers = Array.from(el().querySelectorAll('th')).map((n) =>
      n.textContent?.trim()
    )
    expect(headers).toEqual(['Name', 'Email', 'Role', 'Status', 'Sign-up date'])
    expect(rowEl(1).textContent).toContain('p2@example.com')
    expect(rowEl(1).textContent).toContain('System admin')
    expect(rowEl(1).textContent).toContain('Blocked')
    expect(rowEl(1).textContent).toContain('04/03/2026')
    expect(el().textContent).not.toMatch(/phone|mobile/i)
  })

  it('shows the platform users total from its own list', async () => {
    await render('SystemAdmin', ['PlatformAdministration'])
    const total = el().querySelector('.ps__total')
    expect(total?.textContent).toContain('Platform users')
    expect(total?.querySelector('.ps__total-value')?.textContent).toBe('3')
  })

  it('has no add, block or unblock action', async () => {
    await render('SystemOwner', [
      'PlatformAdministration',
      'ManagePlatformUsers'
    ])
    expect(el().textContent).not.toMatch(/\b(add|block user|unblock)\b/i)
  })

  it('SystemOwner sees the role select on other rows, not on his own', async () => {
    await render('SystemOwner', [
      'PlatformAdministration',
      'ManagePlatformUsers'
    ])
    expect(rowEl(0).querySelector('p-select')).toBeNull()
    expect(rowEl(0).textContent).toContain('System owner')
    expect(rowEl(1).querySelector('p-select')).not.toBeNull()
    expect(rowEl(2).querySelector('p-select')).not.toBeNull()
  })

  it.each(['SystemAdmin', 'SystemSupport'] as const)(
    '%s sees the role select on other rows only (team decision)',
    async (role) => {
      await render(role, mockPermissionsForRole(role))
      expect(rowEl(0).querySelector('p-select')).toBeNull()
      expect(rowEl(1).querySelector('p-select')).not.toBeNull()
      expect(rowEl(2).querySelector('p-select')).not.toBeNull()
    }
  )

  it('a user without ManagePlatformUsers never sees the role select', async () => {
    await render('SystemAdmin', ['PlatformAdministration'])
    expect(el().querySelector('tbody p-select')).toBeNull()
  })

  it.each(['SystemOwner', 'SystemAdmin', 'SystemSupport'] as const)(
    '%s sees no Reset password on any platform row (refused for now)',
    async (role) => {
      await render(role, mockPermissionsForRole(role))
      expect(el().querySelector('tbody p-button')).toBeNull()
      expect(el().textContent).not.toMatch(/reset password/i)
    }
  )

  it('marks his own row', async () => {
    await render('SystemAdmin', ['PlatformAdministration'])
    expect(rowEl(0).textContent).toContain('You')
    expect(rowEl(1).textContent).not.toContain('You')
  })

  it('role change goes through the store with the chosen role', async () => {
    await render('SystemOwner', [
      'PlatformAdministration',
      'ManagePlatformUsers'
    ])
    const store = TestBed.inject(PlatformStaffStore)
    const spy = jest.spyOn(store, 'changeRole').mockResolvedValue('failed')
    const cmp = fixture.componentInstance as unknown as {
      onRoleChange(
        r: UserRow,
        role: 'SystemAdmin',
        select: { writeValue(v: unknown): void }
      ): Promise<void>
    }
    const select = { writeValue: jest.fn() }
    await cmp.onRoleChange(PAGE.items[2], 'SystemAdmin', select)
    expect(spy).toHaveBeenCalledWith(
      'p3',
      'User p3',
      'SystemAdmin',
      'System admin'
    )
    // A failed or cancelled change puts the real role back in the select.
    expect(select.writeValue).toHaveBeenCalledWith('SystemSupport')
  })
})
