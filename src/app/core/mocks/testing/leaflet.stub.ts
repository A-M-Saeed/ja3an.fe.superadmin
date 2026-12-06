/** Minimal no-op Leaflet surface so no spec loads real Leaflet under jsdom. */
const layer = () => {
  const l: Record<string, unknown> = {}
  const chain = () => l
  for (const m of [
    'addTo',
    'remove',
    'on',
    'off',
    'bindPopup',
    'bindTooltip',
    'setStyle',
    'setLatLng',
    'setLatLngs'
  ]) {
    l[m] = chain
  }
  l['getBounds'] = () => latLngBounds()
  return l
}

export const map = () => {
  const m: Record<string, unknown> = {}
  for (const k of [
    'setView',
    'fitBounds',
    'addLayer',
    'removeLayer',
    'invalidateSize',
    'on',
    'off'
  ]) {
    m[k] = () => m
  }
  m['remove'] = () => undefined
  m['getZoom'] = () => 0
  return m
}
export const tileLayer = () => layer()
export const marker = () => layer()
export const polygon = () => layer()
export const latLngBounds = () => ({
  extend: () => undefined,
  isValid: () => true,
  getCenter: () => ({ lat: 0, lng: 0 })
})
export const icon = () => ({})
export const Icon = { Default: { mergeOptions: () => undefined } }

export default { map, tileLayer, marker, polygon, latLngBounds, icon, Icon }
