/**
 * Stage 1 of the backend's Egypt check: the bounding box of `EgyptBoundary`
 * in `ja3an.be.system` (data-model.md Validation rules > Branch location).
 * Stage 2 (the national border polygon) is not available to the browser, so
 * a point inside the box can still be rejected by the server with
 * `OutsideEgypt`.
 */
export const MIN_LONGITUDE = 24.6
export const MAX_LONGITUDE = 37.0
export const MIN_LATITUDE = 21.9
export const MAX_LATITUDE = 31.8

/** True when both values are finite numbers within -90..90 / -180..180. */
export function isValidCoordinate(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  )
}

export const isValidLatitude = (lat: number): boolean =>
  Number.isFinite(lat) && lat >= -90 && lat <= 90

export const isValidLongitude = (lng: number): boolean =>
  Number.isFinite(lng) && lng >= -180 && lng <= 180

/** Inclusive on all four edges; `NaN` and infinite values are outside. */
export function isInsideEgypt(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lng >= MIN_LONGITUDE &&
    lng <= MAX_LONGITUDE &&
    lat >= MIN_LATITUDE &&
    lat <= MAX_LATITUDE
  )
}
