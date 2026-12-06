import { Routes } from '@angular/router'
import { PlatformStaffStore } from './platform-staff.store'

export const PLATFORM_STAFF_ROUTES: Routes = [
  {
    path: '',
    providers: [PlatformStaffStore],
    data: { titleKey: 'SHELL.nav.platformStaff' },
    loadComponent: () =>
      import('./platform-staff.page').then((m) => m.PlatformStaffPageComponent)
  }
]
