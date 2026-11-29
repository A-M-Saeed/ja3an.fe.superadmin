import { Routes } from '@angular/router'
import { RestaurantsSalesStore } from './restaurants-sales.store'

export const RESTAURANTS_SALES_ROUTES: Routes = [
  {
    path: '',
    providers: [RestaurantsSalesStore],
    data: { titleKey: 'SHELL.nav.restaurantsSales' },
    loadComponent: () =>
      import('./restaurants-sales.page').then(
        (m) => m.RestaurantsSalesPageComponent
      )
  }
]
