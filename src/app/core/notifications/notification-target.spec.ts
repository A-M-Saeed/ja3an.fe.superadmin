import { resolveNotificationTarget } from './notification-target'

const FALLBACK = '/support-requests'
const GUID = 'a0000000-0000-4000-8000-000000000001'

describe('resolveNotificationTarget', () => {
  it('accepts superadmin:support-requests/{id}', () => {
    expect(
      resolveNotificationTarget(`superadmin:support-requests/${GUID}`)
    ).toBe(`/support-requests/${GUID}`)
  })

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['empty', ''],
    ['another scheme', 'https://evil.example/support-requests/1'],
    ['javascript scheme', 'javascript:alert(1)'],
    ['a different superadmin target', 'superadmin:users/1'],
    ['an in-app path', '/support-requests/1'],
    ['a protocol-relative url', '//evil.example'],
    ['a double slash', 'superadmin:support-requests//evil.example'],
    ['a backslash', 'superadmin:support-requests/1\\2'],
    ['a parent segment', 'superadmin:support-requests/../users'],
    ['a bare parent segment', 'superadmin:support-requests/..'],
    ['a nested path', 'superadmin:support-requests/1/edit'],
    ['a query string', 'superadmin:support-requests/1?x=1'],
    ['a newline', 'superadmin:support-requests/1\n2'],
    ['a null character', 'superadmin:support-requests/1\u00002'],
    ['a tab', 'superadmin:support-requests/\t1'],
    ['a missing id', 'superadmin:support-requests/'],
    ['an uppercase scheme', 'SUPERADMIN:support-requests/1']
  ])('falls back for %s', (_name, link) => {
    expect(resolveNotificationTarget(link)).toBe(FALLBACK)
  })
})
