/** Marker image URLs, resolved against the page base (any base href). */
export interface MarkerIconUrls {
  iconUrl: string
  iconRetinaUrl: string
  shadowUrl: string
}

/**
 * Absolute URLs of the Leaflet marker images under `assets/leaflet/`. They are
 * used for an explicit `L.icon` (not `L.Icon.Default`, which prepends its own
 * detected `imagePath` to every URL and so breaks absolute ones).
 */
export function markerIconUrls(baseUri: string): MarkerIconUrls {
  const at = (file: string): string =>
    new URL(`assets/leaflet/${file}`, baseUri).href
  return {
    iconUrl: at('marker-icon.png'),
    iconRetinaUrl: at('marker-icon-2x.png'),
    shadowUrl: at('marker-shadow.png')
  }
}

/** Shown for a zone with no name (the name may be null). */
export const ZONE_NAME_DASH = '—'

/**
 * Zone names for the drawn main polygons, in the same order as the rings. A
 * null or blank name becomes a dash.
 */
export function mainZoneNames(
  zones: readonly {
    name: string | null
    isExcluded: boolean
    coordinates: readonly unknown[]
  }[]
): string[] {
  return zones
    .filter((z) => z.coordinates.length >= 3 && !z.isExcluded)
    .map((z) => z.name?.trim() || ZONE_NAME_DASH)
}
