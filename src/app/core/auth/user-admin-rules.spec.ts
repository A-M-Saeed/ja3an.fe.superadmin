import {
  MANAGE_PLATFORM_USERS,
  MANAGE_PLATFORM_USERS_ROLES,
  mockPermissionsForRole,
  canChangePlatformRoles,
  canResetPassword,
  isPlatformRoleCode,
  resetPasswordDecision
} from './user-admin-rules'

describe('user admin rules', () => {
  it('only a holder of ManagePlatformUsers may change roles', () => {
    expect(canChangePlatformRoles([MANAGE_PLATFORM_USERS])).toBe(true)
    expect(canChangePlatformRoles(['PlatformAdministration'])).toBe(false)
    expect(canChangePlatformRoles([])).toBe(false)
    expect(canChangePlatformRoles(null)).toBe(false)
  })

  it('all three platform roles hold ManagePlatformUsers for now', () => {
    for (const role of [
      'SystemOwner',
      'SystemAdmin',
      'SystemSupport'
    ] as const) {
      expect(MANAGE_PLATFORM_USERS_ROLES).toContain(role)
      expect(canChangePlatformRoles(mockPermissionsForRole(role))).toBe(true)
    }
  })

  it('knows the three platform role codes', () => {
    for (const r of ['SystemOwner', 'SystemAdmin', 'SystemSupport']) {
      expect(isPlatformRoleCode(r)).toBe(true)
    }
    expect(isPlatformRoleCode('RestaurantOwner')).toBe(false)
  })

  it('role names are exact and case-sensitive', () => {
    for (const r of [
      'systemowner',
      'SYSTEMADMIN',
      'systemSupport',
      ' SystemOwner',
      'Admin'
    ]) {
      expect(isPlatformRoleCode(r)).toBe(false)
    }
  })

  describe('canResetPassword (permission AND matrix)', () => {
    const run = (perms: string[], role: string, kind: 'owner' | 'platform') =>
      canResetPassword(perms, {
        actorId: 'me',
        actorRoles: [role],
        targetId: 't',
        targetKind: kind
      })

    it('needs the permission even when the matrix allows', () => {
      expect(run([MANAGE_PLATFORM_USERS], 'SystemOwner', 'owner')).toBe(true)
      expect(run(['PlatformAdministration'], 'SystemOwner', 'owner')).toBe(
        false
      )
      expect(run([], 'SystemAdmin', 'owner')).toBe(false)
    })

    it('needs the matrix even when the permission is held', () => {
      expect(run([MANAGE_PLATFORM_USERS], 'SystemOwner', 'platform')).toBe(
        false
      )
      expect(run([MANAGE_PLATFORM_USERS], 'SystemSupport', 'owner')).toBe(true)
    })
  })

  describe('reset password matrix', () => {
    const check = (
      role: string,
      targetKind: 'owner' | 'staff' | 'platform',
      targetId = 't'
    ) =>
      resetPasswordDecision({
        actorId: 'me',
        actorRoles: [role],
        targetId,
        targetKind
      })

    it('SystemOwner and SystemAdmin reset owners and staff', () => {
      for (const role of ['SystemOwner', 'SystemAdmin']) {
        expect(check(role, 'owner')).toBe('allowed')
        expect(check(role, 'staff')).toBe('allowed')
      }
    })

    it('SystemSupport resets owners and staff', () => {
      expect(check('SystemSupport', 'owner')).toBe('allowed')
      expect(check('SystemSupport', 'staff')).toBe('allowed')
    })

    it('platform users are refused for every actor for now', () => {
      for (const role of ['SystemOwner', 'SystemAdmin', 'SystemSupport']) {
        expect(check(role, 'platform')).toBe('forbidden')
      }
    })

    it('nobody resets himself', () => {
      for (const role of ['SystemOwner', 'SystemAdmin', 'SystemSupport']) {
        expect(check(role, 'platform', 'me')).toBe('own')
        expect(check(role, 'owner', 'me')).toBe('own')
        expect(check(role, 'staff', 'me')).toBe('own')
      }
    })

    it('a non-platform role is refused and the legacy Admin counts as owner', () => {
      expect(check('RestaurantOwner', 'owner')).toBe('forbidden')
      expect(check('RestaurantOwner', 'staff')).toBe('forbidden')
      expect(check('Admin', 'owner')).toBe('allowed')
      expect(check('Admin', 'platform')).toBe('forbidden')
    })
  })
})
