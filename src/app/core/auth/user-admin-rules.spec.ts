import {
  MANAGE_PLATFORM_USERS,
  canChangePlatformRoles,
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

  it('knows the three platform role codes', () => {
    for (const r of ['SystemOwner', 'SystemAdmin', 'SystemSupport']) {
      expect(isPlatformRoleCode(r)).toBe(true)
    }
    expect(isPlatformRoleCode('RestaurantOwner')).toBe(false)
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

    it('SystemOwner and SystemAdmin reset owners, staff and platform users', () => {
      for (const role of ['SystemOwner', 'SystemAdmin']) {
        expect(check(role, 'owner')).toBe('allowed')
        expect(check(role, 'staff')).toBe('allowed')
        expect(check(role, 'platform')).toBe('allowed')
      }
    })

    it('SystemSupport resets owners and staff, never platform users', () => {
      expect(check('SystemSupport', 'owner')).toBe('allowed')
      expect(check('SystemSupport', 'staff')).toBe('allowed')
      expect(check('SystemSupport', 'platform')).toBe('forbidden')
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
      expect(check('Admin', 'platform')).toBe('allowed')
    })
  })
})
