import { Routes } from '@angular/router'
import { DataQualityStore } from './data-quality.store'

export const DATA_QUALITY_ROUTES: Routes = [
  {
    path: '',
    providers: [DataQualityStore],
    data: { titleKey: 'SHELL.nav.dataQuality' },
    loadComponent: () =>
      import('./data-quality.page').then((m) => m.DataQualityPageComponent)
  }
]
