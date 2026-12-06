/** Used for any server icon name that is not mapped below. */
export const DEFAULT_NOTIFICATION_ICON = 'pi pi-bell'

/** Server icon names (Material style) mapped to PrimeIcons classes. */
const ICONS: Readonly<Record<string, string>> = {
  support_agent: 'pi pi-headphones',
  timer: 'pi pi-clock',
  swap_horiz: 'pi pi-arrow-right-arrow-left',
  notifications: 'pi pi-bell',
  info: 'pi pi-info-circle',
  warning: 'pi pi-exclamation-triangle',
  error: 'pi pi-times-circle',
  check_circle: 'pi pi-check-circle',
  person: 'pi pi-user',
  schedule: 'pi pi-clock'
}

/** The PrimeIcons class for a server icon name, with a default fallback. */
export function notificationIcon(name: string | null | undefined): string {
  if (!name) return DEFAULT_NOTIFICATION_ICON
  return Object.hasOwn(ICONS, name) ? ICONS[name] : DEFAULT_NOTIFICATION_ICON
}
