import { mainZoneNames, markerIconUrls } from './leaflet-icon-urls'
import { buildZoneRings, type MapZone } from './map-adapter'

describe('markerIconUrls', () => {
  it('resolves against the base URI exactly once', () => {
    const u = markerIconUrls('http://localhost:4200/')
    expect(u.iconUrl).toBe(
      'http://localhost:4200/assets/leaflet/marker-icon.png'
    )
    expect(u.iconRetinaUrl).toBe(
      'http://localhost:4200/assets/leaflet/marker-icon-2x.png'
    )
    expect(u.shadowUrl).toBe(
      'http://localhost:4200/assets/leaflet/marker-shadow.png'
    )
  })

  it('honours a sub-path base href', () => {
    expect(markerIconUrls('https://x.test/admin/').iconUrl).toBe(
      'https://x.test/admin/assets/leaflet/marker-icon.png'
    )
  })
})

describe('mainZoneNames', () => {
  const ring = [
    { latitude: 0, longitude: 0 },
    { latitude: 0, longitude: 1 },
    { latitude: 1, longitude: 1 }
  ]
  const zone = (name: string, coords = ring, isExcluded = false): MapZone => ({
    id: name,
    name,
    isExcluded,
    coordinates: coords
  })

  it('shows a dash for a zone with no name', () => {
    const named = zone('A')
    const nameless: MapZone = { ...named, id: 'n', name: null }
    const blank: MapZone = { ...named, id: 'b', name: '  ' }
    expect(mainZoneNames([nameless, blank, named])).toEqual(['—', '—', 'A'])
  })

  it('skips zones with fewer than 3 points so names align with rings', () => {
    const zones = [
      zone('A', ring.slice(0, 2)),
      zone('B'),
      zone('H', ring, true)
    ]
    expect(buildZoneRings(zones).main).toHaveLength(1)
    expect(mainZoneNames(zones)).toEqual(['B'])
  })
})
