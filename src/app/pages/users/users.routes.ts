import { Routes } from '@angular/router'
import { UsersStore } from './users.store'

export const USERS_ROUTES: Routes = [
  {
    path: '',
    providers: [UsersStore],
    data: { titleKey: 'SHELL.nav.users' },
    loadComponent: () =>
      import('./users.page').then((m) => m.UsersPageComponent)
  }
]
