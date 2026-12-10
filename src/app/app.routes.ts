import { Routes } from '@angular/router'
import { authGuard } from '@core/auth/guards/auth.guard'
import { guestGuard } from '@core/auth/guards/guest.guard'
import { platformGuard } from '@core/auth/guards/platform.guard'
import { LOOKUPS_API, createLookupsApi } from '@core/lookups/lookups-api'
import { LookupsStore } from '@core/lookups/lookups.store'
import {
  RESTAURANT_OPTIONS_API,
  createRestaurantOptionsApi
} from '@core/restaurant-options/restaurant-options-api'
import {
  GRANT_EDIT_API,
  createGrantEditApi
} from '@pages/restaurants/edit/grant-edit-api'
import {
  GRANTS_API,
  createGrantsApi
} from '@pages/support-requests/support-requests-api'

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
    // One shared options list for the sales, users and restaurants pages.
    // Later domain tasks add their shared tokens here.
    providers: [
      {
        provide: RESTAURANT_OPTIONS_API,
        useFactory: createRestaurantOptionsApi
      },
      { provide: LOOKUPS_API, useFactory: createLookupsApi },
      { provide: GRANTS_API, useFactory: createGrantsApi },
      { provide: GRANT_EDIT_API, useFactory: createGrantEditApi },
      LookupsStore
    ],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'revenue' },
      {
        path: 'revenue',
        loadChildren: () =>
          import('@pages/revenue/revenue.routes').then((m) => m.REVENUE_ROUTES)
      },
      {
        path: 'data-quality',
        loadChildren: () =>
          import('@pages/data-quality/data-quality.routes').then(
            (m) => m.DATA_QUALITY_ROUTES
          )
      },
      {
        path: 'restaurants-revenue',
        loadChildren: () =>
          import('@pages/restaurants-revenue/restaurants-revenue.routes').then(
            (m) => m.RESTAURANTS_REVENUE_ROUTES
          )
      },
      { path: 'restaurants-sales', redirectTo: 'restaurants-revenue' },
      {
        path: 'users',
        loadChildren: () =>
          import('@pages/users/users.routes').then((m) => m.USERS_ROUTES)
      },
      {
        path: 'platform-staff',
        loadChildren: () =>
          import('@pages/platform-staff/platform-staff.routes').then(
            (m) => m.PLATFORM_STAFF_ROUTES
          )
      },
      {
        path: 'restaurants',
        loadChildren: () =>
          import('@pages/restaurants/restaurants.routes').then(
            (m) => m.RESTAURANTS_ROUTES
          )
      },
      {
        path: 'support-requests',
        data: { titleKey: 'SHELL.nav.supportRequests' },
        loadChildren: () =>
          import('@pages/support-requests/support-requests.routes').then(
            (m) => m.SUPPORT_REQUESTS_ROUTES
          )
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
