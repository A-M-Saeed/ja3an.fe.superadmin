export interface NavItem {
  /** Transloco key under `SHELL.nav`. */
  labelKey: string
  /** PrimeIcons class. */
  icon: string
  route: string
}

/** The pages of the portal, in sidebar order. */
export const NAV_ITEMS: readonly NavItem[] = [
  {
    labelKey: 'SHELL.nav.revenue',
    icon: 'pi pi-chart-line',
    route: '/revenue'
  },
  {
    labelKey: 'SHELL.nav.dataQuality',
    icon: 'pi pi-verified',
    route: '/data-quality'
  },
  {
    labelKey: 'SHELL.nav.restaurantsRevenue',
    icon: 'pi pi-shop',
    route: '/restaurants-revenue'
  },
  { labelKey: 'SHELL.nav.users', icon: 'pi pi-users', route: '/users' },
  {
    labelKey: 'SHELL.nav.platformStaff',
    icon: 'pi pi-id-card',
    route: '/platform-staff'
  },
  {
    labelKey: 'SHELL.nav.restaurants',
    icon: 'pi pi-building',
    route: '/restaurants'
  },
  {
    labelKey: 'SHELL.nav.supportRequests',
    icon: 'pi pi-headphones',
    route: '/support-requests'
  }
]
