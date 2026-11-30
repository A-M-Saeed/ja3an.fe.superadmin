import { Routes } from '@angular/router'
import { editGrantGuard } from './edit/edit-grant.guard'
import { editSectionLeaveGuard } from './edit/edit-section-leave.guard'
import { RestaurantsListStore } from './restaurants-list.store'
import { RESTAURANT_SECTIONS } from './restaurant-sections'

const notFound = () =>
  import('../not-found/not-found.component').then((m) => m.NotFoundComponent)

const readSection = () =>
  import('./restaurant-section.page').then(
    (m) => m.RestaurantSectionPageComponent
  )

const editSection = () =>
  import('./edit/restaurant-edit-section.page').then(
    (m) => m.RestaurantEditSectionPageComponent
  )

/**
 * Details: `/restaurants/:restaurantId` (Basics), `.../branches`, `.../settings`,
 * `.../plan`, `.../menu`, `.../devices`, `.../shifts`; an unknown section is
 * not-found. Edit: the same sections under
 * `/restaurants/:restaurantId/edit/:grantId`, guarded by `editGrantGuard`.
 *
 * The details, financials and edit stores are NOT route providers: Angular
 * caches a route's injector and never destroys it, so a store there would
 * outlive the page. The shell components provide them, so their lifetime is
 * the shell's and the section pages (in the router outlet) share them.
 */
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
    data: { titleKey: 'SHELL.nav.restaurants' },
    loadComponent: () =>
      import('./edit/restaurant-edit.page').then(
        (m) => m.RestaurantEditPageComponent
      ),
    children: [
      ...RESTAURANT_SECTIONS.map((s) => ({
        path: s.path,
        data: { section: s.key },
        canDeactivate: [editSectionLeaveGuard],
        loadComponent: editSection
      })),
      { path: '**', loadComponent: notFound }
    ]
  },
  {
    path: ':restaurantId',
    data: { titleKey: 'SHELL.nav.restaurants' },
    loadComponent: () =>
      import('./restaurant-details.page').then(
        (m) => m.RestaurantDetailsPageComponent
      ),
    children: [
      ...RESTAURANT_SECTIONS.map((s) => ({
        path: s.path,
        data: { section: s.key },
        loadComponent: readSection
      })),
      { path: '**', loadComponent: notFound }
    ]
  }
]
