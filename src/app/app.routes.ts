import { Routes } from '@angular/router'
import { authGuard } from '@core/auth/guards/auth.guard'
import { guestGuard } from '@core/auth/guards/guest.guard'
import { platformGuard } from '@core/auth/guards/platform.guard'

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
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'revenue' },
      {
        path: 'revenue',
        loadComponent: () =>
          import('@pages/page-stub/page-stub.component').then(
            (m) => m.PageStubComponent
          ),
        data: { titleKey: 'SHELL.nav.revenue' }
      }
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
