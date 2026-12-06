import { RestaurantDetails } from '@pages/restaurants/restaurant-details.types'
import { mockStore } from '../mock-store'
import { getRestaurantDetailsSeed } from './restaurant-details-seed'

/**
 * Mock-only. The details a restaurant has once the P6 edit mock changed
 * something: only edited restaurants are stored (`sa.mock.restaurantDetails`),
 * every other id still reads the deterministic seed, so a refetch of the
 * details reflects the edits.
 */
const store = mockStore<Record<string, RestaurantDetails>>('restaurantDetails')

/** A fresh copy (stored edits first, then the seed), or `undefined`. */
export function loadRestaurantDetails(
  id: string
): RestaurantDetails | undefined {
  return store.get()?.[id] ?? getRestaurantDetailsSeed(id)
}

export function saveRestaurantDetails(details: RestaurantDetails): void {
  store.update((all) => ({ ...(all ?? {}), [details.id]: details }))
}
