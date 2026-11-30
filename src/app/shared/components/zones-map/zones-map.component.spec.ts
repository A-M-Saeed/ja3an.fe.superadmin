import { ComponentFixture, TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { Subject } from 'rxjs'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import {
  buildZoneRings,
  MAP_ADAPTER_FACTORY,
  type MapAdapter,
  type MapAdapterFactory,
  type MapPoint,
  type MapZone
} from './map-adapter'
import { ZonesMapComponent } from './zones-map.component'

class FakeMapAdapter implements MapAdapter {
  readonly clicks = new Subject<MapPoint>()
  readonly clicked$ = this.clicks.asObservable()
  readonly calls: { fn: string; arg: unknown }[] = []
  destroyed = false
  setView = (c: MapPoint, z: number) => this.log('setView', [c, z])
  fitBounds = (p: readonly MapPoint[]) => this.log('fitBounds', p)
  drawPolygons = (z: readonly MapZone[]) => this.log('drawPolygons', z)
  setMarker = (p: MapPoint | null) => this.log('setMarker', p)
  moveMarker = (p: MapPoint) => this.log('moveMarker', p)
  destroy = () => {
    this.destroyed = true
  }
  last(fn: string): unknown {
    return [...this.calls].reverse().find((c) => c.fn === fn)?.arg
  }
  has(fn: string): boolean {
    return this.calls.some((c) => c.fn === fn)
  }
  private log(fn: string, arg: unknown): void {
    this.calls.push({ fn, arg })
  }
}

const main: MapZone = {
  id: 'z1',
  name: 'Downtown',
  isExcluded: false,
  coordinates: [
    { latitude: 30, longitude: 31 },
    { latitude: 30, longitude: 32 },
    { latitude: 31, longitude: 32 }
  ]
}
const hole: MapZone = {
  id: 'z2',
  name: 'Airport',
  isExcluded: true,
  coordinates: [
    { latitude: 30.2, longitude: 31.2 },
    { latitude: 30.2, longitude: 31.4 },
    { latitude: 30.4, longitude: 31.4 }
  ]
}

describe('ZonesMapComponent', () => {
  let fixture: ComponentFixture<ZonesMapComponent>
  let adapter: FakeMapAdapter
  const el = (): HTMLElement => fixture.nativeElement

  async function setup(factory: MapAdapterFactory): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [
        ZonesMapComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [{ provide: MAP_ADAPTER_FACTORY, useValue: factory }]
    }).compileComponents()
    fixture = TestBed.createComponent(ZonesMapComponent)
  }

  async function render(inputs: Record<string, unknown>): Promise<void> {
    for (const [k, v] of Object.entries(inputs)) {
      fixture.componentRef.setInput(k, v)
    }
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges()
      await fixture.whenStable()
    }
  }

  beforeEach(async () => {
    adapter = new FakeMapAdapter()
    await setup(async () => adapter)
  })

  it('is a labelled region listing the zone names as a text alternative', async () => {
    await render({ zones: [main, hole], latitude: 30.1, longitude: 31.1 })
    const region = el().querySelector('[role="region"]')!
    expect(region.getAttribute('aria-label')).toBe('Delivery zones map')
    const items = Array.from(el().querySelectorAll('.zones__item')).map((i) =>
      i.textContent?.replace(/\s+/g, ' ').trim()
    )
    expect(items).toEqual(['Downtown Delivery area', 'Airport Excluded area'])
  })

  it('shows the empty texts and creates no map without zones or location', async () => {
    await render({ zones: [], latitude: null, longitude: null })
    expect(el().textContent).toContain('This branch has no delivery zones.')
    expect(el().textContent).toContain('This branch has no location set.')
    expect(adapter.calls).toHaveLength(0)
  })

  it('shows the no-zones text and the marker for a branch with a location', async () => {
    await render({ zones: [], latitude: 30.1, longitude: 31.1 })
    expect(el().textContent).toContain('This branch has no delivery zones.')
    expect(el().textContent).not.toContain('no location set')
    expect(adapter.last('setMarker')).toEqual({
      latitude: 30.1,
      longitude: 31.1
    })
    expect(adapter.last('setView')).toEqual([
      { latitude: 30.1, longitude: 31.1 },
      15
    ])
  })

  it.each([
    [null, 31.1],
    [30.1, null],
    [null, null]
  ])('sets no marker for latitude %s and longitude %s', async (lat, lng) => {
    await render({ zones: [main], latitude: lat, longitude: lng })
    expect(el().textContent).toContain('This branch has no location set.')
    expect(adapter.last('setMarker')).toBeNull()
    expect(adapter.has('moveMarker')).toBe(false)
  })

  it('passes the zones, excluded ones included, through to the adapter', async () => {
    await render({ zones: [main, hole], latitude: 30.1, longitude: 31.1 })
    expect(adapter.last('drawPolygons')).toEqual([main, hole])
    expect((adapter.last('fitBounds') as MapPoint[]).length).toBe(6)
  })

  it('is read-only: no controls and map clicks change nothing', async () => {
    await render({ zones: [main, hole], latitude: 30.1, longitude: 31.1 })
    expect(
      el().querySelectorAll('button, input, a, select, textarea')
    ).toHaveLength(0)
    adapter.clicks.next({ latitude: 1, longitude: 2 })
    fixture.detectChanges()
    expect(adapter.has('moveMarker')).toBe(false)
  })

  it('view mode is the default: clicks emit nothing and no hint is shown', async () => {
    const emitted: MapPoint[] = []
    fixture.componentInstance.pointClicked.subscribe((p) => emitted.push(p))
    await render({ zones: [main], latitude: 30.1, longitude: 31.1 })
    adapter.clicks.next({ latitude: 1, longitude: 2 })
    expect(emitted).toEqual([])
    expect(el().querySelector('[aria-describedby]')).toBeNull()
    expect(el().querySelector('.canvas--editable')).toBeNull()
  })

  describe('pointEditable', () => {
    it('emits pointClicked for each click and shows the accessible hint', async () => {
      const emitted: MapPoint[] = []
      fixture.componentInstance.pointClicked.subscribe((p) => emitted.push(p))
      await render({
        zones: [main],
        latitude: 30.1,
        longitude: 31.1,
        pointEditable: true
      })
      adapter.clicks.next({ latitude: 30.5, longitude: 31.5 })
      expect(emitted).toEqual([{ latitude: 30.5, longitude: 31.5 }])
      const region = el().querySelector('[role="region"]')!
      const hint = el().querySelector(
        `#${region.getAttribute('aria-describedby')}`
      )!
      expect(hint.textContent).toContain('Click the map')
      expect(el().querySelector('.canvas--editable')).not.toBeNull()
    })

    it('does not move the marker itself, only when the host updates the point', async () => {
      await render({
        zones: [],
        latitude: 30.1,
        longitude: 31.1,
        pointEditable: true
      })
      adapter.clicks.next({ latitude: 30.5, longitude: 31.5 })
      expect(adapter.has('moveMarker')).toBe(false)
      await render({ latitude: 30.5, longitude: 31.5 })
      expect(adapter.last('moveMarker')).toEqual({
        latitude: 30.5,
        longitude: 31.5
      })
    })

    it('creates the map with no point and places the marker once one is set', async () => {
      await render({
        zones: [],
        latitude: null,
        longitude: null,
        pointEditable: true
      })
      expect(adapter.last('setMarker')).toBeNull()
      expect(el().textContent).not.toContain('no location set')
      await render({ latitude: 30.2, longitude: 31.2 })
      expect(adapter.last('setMarker')).toEqual({
        latitude: 30.2,
        longitude: 31.2
      })
    })
  })

  it('follows input changes and destroys the adapter with the component', async () => {
    await render({ zones: [main], latitude: 30.1, longitude: 31.1 })
    await render({ zones: [main, hole], latitude: 30.5, longitude: 31.5 })
    expect(adapter.last('drawPolygons')).toEqual([main, hole])
    expect(adapter.last('setMarker')).toEqual({
      latitude: 30.5,
      longitude: 31.5
    })
    fixture.destroy()
    expect(adapter.destroyed).toBe(true)
  })
})

describe('ZonesMapComponent when the map cannot load', () => {
  it('shows an alert', async () => {
    await TestBed.configureTestingModule({
      imports: [
        ZonesMapComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        {
          provide: MAP_ADAPTER_FACTORY,
          useValue: () => Promise.reject(new Error('no map'))
        }
      ]
    }).compileComponents()
    const fixture = TestBed.createComponent(ZonesMapComponent)
    fixture.componentRef.setInput('zones', [main])
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges()
      await fixture.whenStable()
    }
    expect(
      fixture.nativeElement.querySelector('[role="alert"]')?.textContent
    ).toContain('Could not load the map.')
  })
})

describe('buildZoneRings', () => {
  it('cuts every excluded zone out of each main zone as holes', () => {
    const { main: polys, excludedOnly } = buildZoneRings([main, hole])
    expect(polys).toEqual([[main.coordinates, hole.coordinates]])
    expect(excludedOnly).toEqual([])
  })

  it('keeps excluded zones visible when there is no main zone', () => {
    const { main: polys, excludedOnly } = buildZoneRings([hole])
    expect(polys).toEqual([])
    expect(excludedOnly).toEqual([[hole.coordinates]])
  })

  it('ignores zones with fewer than 3 points', () => {
    const tiny: MapZone = {
      ...main,
      id: 'z3',
      coordinates: [main.coordinates[0]]
    }
    expect(buildZoneRings([tiny])).toEqual({ main: [], excludedOnly: [] })
  })
})
