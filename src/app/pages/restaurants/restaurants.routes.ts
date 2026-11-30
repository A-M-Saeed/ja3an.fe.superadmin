import { Routes } from '@angular/router'
import { unsavedChangesGuard } from '@shared/unsaved-changes/unsaved-changes.guard'
import { editGrantGuard } from './edit/edit-grant.guard'
import { EditStore } from './edit/edit.store'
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
  {
    path: ':restaurantId/edit/:grantId',
    canActivate: [editGrantGuard],
    canDeactivate: [unsavedChangesGuard],
    providers: [RestaurantDetailsStore, RestaurantFinancialsStore, EditStore],
    data: { titleKey: 'SHELL.nav.restaurants' },
    loadComponent: () =>
      import('./edit/restaurant-edit.page').then(
        (m) => m.RestaurantEditPageComponent
      )
  },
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
