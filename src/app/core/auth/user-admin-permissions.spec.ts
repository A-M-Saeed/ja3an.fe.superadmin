import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { AuthService } from './auth.service'
import { UserAdminPermissions } from './user-admin-permissions'
import { mockPermissionsForRole } from './user-admin-rules'

function setup(roles: string[], permissions: string[], userId = 'me') {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: AuthService,
        useValue: {
          roles: signal(roles),
          permissions: signal(permissions),
          userId: signal(userId)
        }
      }
    ]
  })
  return TestBed.inject(UserAdminPermissions)
}

describe('UserAdminPermissions', () => {
  it('shows the role select only with ManagePlatformUsers', () => {
    const p = setup(
      ['SystemOwner'],
      ['PlatformAdministration', 'ManagePlatformUsers']
    )
    expect(p.canChangeRoles()).toBe(true)
  })

  it('every platform role can while all three hold the permission', () => {
    for (const role of [
      'SystemOwner',
      'SystemAdmin',
      'SystemSupport'
    ] as const) {
      const p = setup([role], mockPermissionsForRole(role))
      expect(p.canChangeRoles()).toBe(true)
      TestBed.resetTestingModule()
    }
  })

  it('PlatformAdministration alone cannot', () => {
    const p = setup(['SystemSupport'], ['PlatformAdministration'])
    expect(p.canChangeRoles()).toBe(false)
  })

  it('applies the reset matrix to the signed-in user', () => {
    const p = setup(['SystemSupport'], mockPermissionsForRole('SystemSupport'))
    expect(p.canResetPassword('o1', 'owner')).toBe(true)
    expect(p.canResetPassword('s1', 'staff')).toBe(true)
    expect(p.canResetPassword('me', 'staff')).toBe(false)
    expect(p.canResetPassword('p1', 'platform')).toBe(false)
    expect(p.canResetPassword('me', 'owner')).toBe(false)
  })

  it('without ManagePlatformUsers no reset is allowed, whatever the matrix says', () => {
    const p = setup(['SystemOwner'], ['PlatformAdministration'])
    expect(p.canResetPassword('o1', 'owner')).toBe(false)
    expect(p.canResetPassword('s1', 'staff')).toBe(false)
    expect(p.canResetPassword('p1', 'platform')).toBe(false)
  })

  it('knows its own row', () => {
    const p = setup(['SystemAdmin'], [])
    expect(p.isSelf('me')).toBe(true)
    expect(p.isSelf('other')).toBe(false)
    expect(p.isSelf('')).toBe(false)
  })
})
