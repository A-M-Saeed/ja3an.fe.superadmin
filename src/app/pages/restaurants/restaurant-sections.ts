/**
 * The sections of the restaurant details. Each one is its own page (child
 * route): `path` is the URL segment under the details (or edit) route, `label`
 * the key under `RESTAURANTS.sections`, `editable` whether edit mode has a form
 * for it. Basics sits at the base route (empty path).
 */
export const RESTAURANT_SECTIONS = [
  { key: 'basics', path: '', label: 'basics', editable: true },
  { key: 'branches', path: 'branches', label: 'branches', editable: true },
  { key: 'settings', path: 'settings', label: 'settings', editable: true },
  { key: 'plan', path: 'plan', label: 'plan', editable: false },
  { key: 'menu', path: 'menu', label: 'menuCounts', editable: false },
  { key: 'devices', path: 'devices', label: 'devices', editable: true },
  { key: 'shifts', path: 'shifts', label: 'financials', editable: false }
] as const

export type RestaurantSectionKey = (typeof RESTAURANT_SECTIONS)[number]['key']
