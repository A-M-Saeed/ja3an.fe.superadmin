import { Routes } from '@angular/router'
import { GrantDetailStore } from './grant-detail.store'
import { SupportRequestsStore } from './support-requests.store'

export const SUPPORT_REQUESTS_ROUTES: Routes = [
  {
    // The lists stay mounted while a request is open beside them.
    path: '',
    providers: [SupportRequestsStore],
    data: { titleKey: 'SHELL.nav.supportRequests' },
    loadComponent: () =>
      import('./support-requests.page').then(
        (m) => m.SupportRequestsPageComponent
      ),
    children: [
      {
        path: ':grantId',
        providers: [GrantDetailStore],
        data: { titleKey: 'SHELL.nav.supportRequests' },
        loadComponent: () =>
          import('./request-detail-panel.component').then(
            (m) => m.RequestDetailPanelComponent
          )
      }
    ]
  }
]
