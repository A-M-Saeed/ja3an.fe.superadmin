import { Routes } from '@angular/router'
import { OwnerDetailsStore } from './owner-details/owner-details.store'
import { UsersStore } from './users.store'

export const USERS_ROUTES: Routes = [
  {
    path: '',
    providers: [UsersStore],
    data: { titleKey: 'SHELL.nav.users' },
    loadComponent: () =>
      import('./users.page').then((m) => m.UsersPageComponent)
  },
  {
    path: 'owners/:ownerId',
    providers: [OwnerDetailsStore],
    data: { titleKey: 'SHELL.nav.users' },
    loadComponent: () =>
      import('./owner-details/owner-details.page').then(
        (m) => m.OwnerDetailsPageComponent
      )
  }
]
