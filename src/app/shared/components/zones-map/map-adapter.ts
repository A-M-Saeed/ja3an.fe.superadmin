import { InjectionToken } from '@angular/core'
import type { Observable } from 'rxjs'

/** A point on the map, in the contract's own field names (data-model.md). */
export interface MapPoint {
  latitude: number
  longitude: number
}

/**
 * A delivery zone as the map receives it (data-model.md `DeliveryZone`):
 * `coordinates` is an ordered ring of `{ latitude, longitude }` points.
 */
export interface MapZone {
  id: string
  /** May be null: the tooltip then shows a dash. */
  name: string | null
  isExcluded: boolean
  coordinates: readonly MapPoint[]
}

/**
 * The only surface components and specs know about a map. The Leaflet
 * implementation lives in `leaflet-map.adapter.ts`; specs use a fake.
 */
export interface MapAdapter {
  /** Centres the map. */
  setView(center: MapPoint, zoom: number): void
  /** Fits the view to the given points (no-op for an empty list). */
  fitBounds(points: readonly MapPoint[]): void
  /**
   * Replaces the drawn polygons. Every main zone is drawn with all excluded
   * zones as holes (see `buildZoneRings`); read-only, no vertex editing.
   */
  drawPolygons(zones: readonly MapZone[]): void
  /** Shows the marker at the point, or removes it for `null`. */
  setMarker(point: MapPoint | null): void
  /** Moves the existing marker (creates it when there is none). */
  moveMarker(point: MapPoint): void
  /** Emits the point under each map click. */
  readonly clicked$: Observable<MapPoint>
  /** Removes the map and every listener. */
  destroy(): void
}

/** Creates a map in the container; async because Leaflet loads lazily. */
export type MapAdapterFactory = (container: HTMLElement) => Promise<MapAdapter>

/**
 * Default factory: the Leaflet adapter, itself loaded on first use so neither
 * it nor Leaflet is in any eager chunk. Specs provide a fake factory.
 */
export const MAP_ADAPTER_FACTORY = new InjectionToken<MapAdapterFactory>(
  'MAP_ADAPTER_FACTORY',
  {
    providedIn: 'root',
    factory: () => (container) =>
      import('./leaflet-map.adapter').then((m) =>
        m.createLeafletMapAdapter(container)
      )
  }
)

/** One drawable polygon: the outer ring first, then the holes. */
export type ZoneRings = readonly (readonly MapPoint[])[]

/**
 * Turns zones into drawable polygons: each main (not excluded) zone is the
 * outer ring and every excluded zone with at least 3 points is a hole in it.
 * Excluded zones with no main zone to cut from are returned as their own
 * `excludedOnly` polygons so they are still visible.
 */
export function buildZoneRings(zones: readonly MapZone[]): {
  main: ZoneRings[]
  excludedOnly: ZoneRings[]
} {
  const valid = zones.filter((z) => z.coordinates.length >= 3)
  const holes = valid.filter((z) => z.isExcluded).map((z) => z.coordinates)
  const mains = valid.filter((z) => !z.isExcluded)
  if (mains.length === 0) {
    return { main: [], excludedOnly: holes.map((h) => [h]) }
  }
  return {
    main: mains.map((z) => [z.coordinates, ...holes]),
    excludedOnly: []
  }
}

/** Latitude/longitude bounds centre used when nothing is known (Cairo). */
export const DEFAULT_MAP_CENTER: MapPoint = {
  latitude: 30.0444,
  longitude: 31.2357
}
export const DEFAULT_MAP_ZOOM = 6
export const POINT_MAP_ZOOM = 15
