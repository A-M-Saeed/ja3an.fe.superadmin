import { Routes } from '@angular/router'

export const RESTAURANTS_REVENUE_ROUTES: Routes = [
  {
    path: '',
    data: { titleKey: 'SHELL.nav.restaurantsRevenue' },
    loadComponent: () =>
      import('./restaurants-revenue.page').then(
        (m) => m.RestaurantsRevenuePageComponent
      )
  }
]
