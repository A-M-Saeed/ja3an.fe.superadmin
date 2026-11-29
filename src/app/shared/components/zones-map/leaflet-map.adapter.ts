import type * as Leaflet from 'leaflet'
import { Observable, Subject } from 'rxjs'
import { mainZoneNames, markerIconUrls } from './leaflet-icon-urls'
import {
  buildZoneRings,
  type MapAdapter,
  type MapPoint,
  type MapZone
} from './map-adapter'

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'

/** Resolves a build output file against the page base (works under any base href). */
function assetUrl(path: string): string {
  return new URL(path, document.baseURI).href
}

/** Attaches the lazy `leaflet` style bundle (angular.json `bundleName`) once. */
function ensureStylesheet(): void {
  const href = assetUrl('leaflet.css')
  const present = Array.from(
    document.head.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')
  ).some((l) => l.href === href)
  if (present) return
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = href
  document.head.appendChild(link)
}

const toLatLng = (p: MapPoint): [number, number] => [p.latitude, p.longitude]

/**
 * Leaflet implementation of `MapAdapter`. Leaflet is only reached through the
 * dynamic `import('leaflet')` below, so it stays a lazy chunk.
 */
export async function createLeafletMapAdapter(
  container: HTMLElement
): Promise<MapAdapter> {
  const L: typeof Leaflet = await import('leaflet')
  ensureStylesheet()
  // Explicit icon: `L.Icon.Default` would prepend its own imagePath to these
  // absolute URLs.
  const markerIcon = L.icon({
    ...markerIconUrls(document.baseURI),
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
    tooltipAnchor: [16, -28],
    shadowSize: [41, 41]
  })

  const map = L.map(container)
  L.tileLayer(TILE_URL, { attribution: ATTRIBUTION, maxZoom: 19 }).addTo(map)
  const polygons = L.layerGroup().addTo(map)
  let marker: Leaflet.Marker | null = null
  const clicks = new Subject<MapPoint>()
  map.on('click', (e: Leaflet.LeafletMouseEvent) =>
    clicks.next({ latitude: e.latlng.lat, longitude: e.latlng.lng })
  )

  const drawZone = (
    rings: readonly (readonly MapPoint[])[],
    excluded: boolean,
    name?: string
  ): void => {
    const shape = L.polygon(
      rings.map((r) => r.map(toLatLng)),
      excluded
        ? { color: '#ef6c33', dashArray: '6', weight: 2, fillOpacity: 0.15 }
        : { color: '#52194f', weight: 2, fillOpacity: 0.2 }
    )
    if (name) shape.bindTooltip(name)
    shape.addTo(polygons)
  }

  return {
    setView: (center, zoom) => {
      map.setView(toLatLng(center), zoom)
    },
    fitBounds: (points) => {
      if (points.length === 0) return
      map.fitBounds(L.latLngBounds(points.map(toLatLng)), { padding: [24, 24] })
    },
    drawPolygons: (zones: readonly MapZone[]) => {
      polygons.clearLayers()
      const { main, excludedOnly } = buildZoneRings(zones)
      const names = mainZoneNames(zones)
      main.forEach((rings, i) => drawZone(rings, false, names[i]))
      excludedOnly.forEach((rings) => drawZone(rings, true))
    },
    setMarker: (point) => {
      marker?.remove()
      marker = null
      if (point)
        marker = L.marker(toLatLng(point), { icon: markerIcon }).addTo(map)
    },
    moveMarker: (point) => {
      if (marker) marker.setLatLng(toLatLng(point))
      else marker = L.marker(toLatLng(point), { icon: markerIcon }).addTo(map)
    },
    clicked$: new Observable<MapPoint>((s) => clicks.subscribe(s)),
    destroy: () => {
      clicks.complete()
      map.remove()
    }
  }
}
