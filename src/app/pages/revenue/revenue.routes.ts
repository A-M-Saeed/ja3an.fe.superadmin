import { Routes } from '@angular/router'
import { RevenueStore } from './revenue.store'

export const REVENUE_ROUTES: Routes = [
  {
    path: '',
    providers: [RevenueStore],
    data: { titleKey: 'SHELL.nav.revenue' },
    loadComponent: () =>
      import('./revenue.page').then((m) => m.RevenuePageComponent)
  }
]
