import { Route, Routes } from '@angular/router'
import { authGuard } from '@core/auth/guards/auth.guard'
import { guestGuard } from '@core/auth/guards/guest.guard'
import { platformGuard } from '@core/auth/guards/platform.guard'

/** Temporary page: each later story replaces its stub route. */
function stub(path: string, titleKey: string): Route {
  return {
    path,
    loadComponent: () =>
      import('@pages/page-stub/page-stub.component').then(
        (m) => m.PageStubComponent
      ),
    data: { titleKey }
  }
}

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('@pages/login/login.component').then((m) => m.LoginComponent)
  },
  {
    path: '',
    canMatch: [authGuard],
    canActivate: [platformGuard],
    loadComponent: () =>
      import('@core/layout/shell/shell.component').then(
        (m) => m.ShellComponent
      ),
    // Later domain tasks add their shared tokens to `providers` here.
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'revenue' },
      {
        path: 'revenue',
        loadChildren: () =>
          import('@pages/revenue/revenue.routes').then((m) => m.REVENUE_ROUTES)
      },
      stub('restaurants-sales', 'SHELL.nav.restaurantsSales'),
      stub('users', 'SHELL.nav.users'),
      stub('restaurants', 'SHELL.nav.restaurants'),
      stub('support-requests', 'SHELL.nav.supportRequests'),
      // Notification target; the support requests story replaces this stub.
      stub('support-requests/:id', 'SHELL.nav.supportRequests')
    ]
  },
  {
    path: '**',
    loadComponent: () =>
      import('@pages/not-found/not-found.component').then(
        (m) => m.NotFoundComponent
      )
  }
]
