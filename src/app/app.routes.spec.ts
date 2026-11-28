import { Route } from '@angular/router'
import { sanitizeReturnUrl } from '@core/auth/safe-return-url'
import { resolveNotificationTarget } from '@core/notifications/notification-target'
import { routes } from './app.routes'

function shellChildren(): Route[] {
  const shell = routes.find((r) => r.path === '' && r.children)
  return shell?.children ?? []
}

describe('app routes', () => {
  it('routes the notification target support-requests/:id inside the shell', () => {
    const child = shellChildren().find((r) => r.path === 'support-requests/:id')
    expect(child).toBeDefined()
    expect(child?.data?.['titleKey']).toBe('SHELL.nav.supportRequests')
  })

  it('agrees with the notification target and the return-url whitelist', () => {
    const target = resolveNotificationTarget(
      'superadmin:support-requests/abc-123'
    )
    expect(target).toBe('/support-requests/abc-123')
    expect(sanitizeReturnUrl(target)).toBe(target)
  })
})
