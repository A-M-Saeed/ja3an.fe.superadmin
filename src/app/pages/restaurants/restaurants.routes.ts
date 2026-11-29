import { Routes } from '@angular/router'
import { RestaurantDetailsStore } from './restaurant-details.store'
import { RestaurantFinancialsStore } from './restaurant-financials.store'
import { RestaurantsListStore } from './restaurants-list.store'

export const RESTAURANTS_ROUTES: Routes = [
  {
    path: '',
    providers: [RestaurantsListStore],
    data: { titleKey: 'SHELL.nav.restaurants' },
    loadComponent: () =>
      import('./restaurants-list.page').then(
        (m) => m.RestaurantsListPageComponent
      )
  },
  // FE-T254 (P6) adds the edit route here, before ':restaurantId'.
  {
    path: ':restaurantId',
    providers: [RestaurantDetailsStore, RestaurantFinancialsStore],
    data: { titleKey: 'SHELL.nav.restaurants' },
    loadComponent: () =>
      import('./restaurant-details.page').then(
        (m) => m.RestaurantDetailsPageComponent
      )
  }
]
