import { Route } from '@angular/router'
import { NAV_ITEMS } from '@core/layout/nav-items'
import { sanitizeReturnUrl } from '@core/auth/safe-return-url'
import { resolveNotificationTarget } from '@core/notifications/notification-target'
import { routes } from './app.routes'

function shellChildren(): Route[] {
  const shell = routes.find((r) => r.path === '' && r.children)
  return shell?.children ?? []
}

describe('app routes', () => {
  it('routes support-requests (and its :grantId child) inside the shell', () => {
    const child = shellChildren().find((r) => r.path === 'support-requests')
    expect(child?.loadChildren).toBeDefined()
    expect(child?.data?.['titleKey']).toBe('SHELL.nav.supportRequests')
  })

  it('routes users (with the owner details child) and platform-staff lazily', () => {
    const children = shellChildren()
    for (const path of ['users', 'platform-staff']) {
      const route = children.find((r) => r.path === path)
      expect(route?.loadChildren).toBeDefined()
    }
  })

  it('agrees with the notification target and the return-url whitelist', () => {
    const target = resolveNotificationTarget(
      'superadmin:support-requests/abc-123'
    )
    expect(target).toBe('/support-requests/abc-123')
    expect(sanitizeReturnUrl(target)).toBe(target)
  })
})

describe('sidebar navigation', () => {
  it('maps every nav item to a real lazy route (no stub)', () => {
    const children = shellChildren()
    for (const item of NAV_ITEMS) {
      const path = item.route.replace(/^\//, '')
      const route = children.find((r) => r.path === path)
      expect(route?.loadChildren).toBeDefined()
      expect(route?.component).toBeUndefined()
    }
  })
})
