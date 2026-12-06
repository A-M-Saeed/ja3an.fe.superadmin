import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  viewChild
} from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { Subject } from 'rxjs'
import {
  MAP_ADAPTER_FACTORY,
  type MapAdapter,
  type MapAdapterFactory,
  type MapPoint
} from '@shared/components/zones-map/map-adapter'
import {
  hasEditingControl,
  makeBranch,
  render,
  setupComponent,
  text
} from '../restaurants-testing'
import {
  BranchesSectionComponent,
  type BranchEditContext
} from './branches-section.component'

class FakeMapAdapter implements MapAdapter {
  readonly clicked$ = new Subject<MapPoint>().asObservable()
  readonly markers: (MapPoint | null)[] = []
  setView = jest.fn()
  fitBounds = jest.fn()
  drawPolygons = jest.fn()
  setMarker = (p: MapPoint | null) => {
    this.markers.push(p)
  }
  moveMarker = jest.fn()
  destroy = jest.fn()
}

@Component({
  imports: [BranchesSectionComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-template #edit let-branch
      ><span class="edit-slot">edit {{ branch.id }}</span></ng-template
    >
    <app-branches-section
      [branches]="branches"
      currency="EGP"
      mode="edit"
      [branchEditTemplate]="tpl()" />
  `
})
class HostComponent {
  readonly tpl = viewChild<TemplateRef<BranchEditContext>>('edit')
  branches = [makeBranch({ workSchedule: [{ day: 'SAT', is24Hours: true }] })]
}

describe('BranchesSectionComponent', () => {
  let fixture: ComponentFixture<BranchesSectionComponent>
  let adapter: FakeMapAdapter
  const el = (): HTMLElement => fixture.nativeElement

  beforeEach(async () => {
    adapter = new FakeMapAdapter()
    const factory: MapAdapterFactory = () => Promise.resolve(adapter)
    fixture = await setupComponent(BranchesSectionComponent, [
      { provide: MAP_ADAPTER_FACTORY, useValue: factory }
    ])
  })

  it('shows a dash for a branch with no name, city, governorate or country', async () => {
    await render(fixture, {
      branches: [
        makeBranch({
          nameAr: null,
          name: null,
          cityName: null,
          cityNameAr: null,
          governerateName: null,
          governerateNameAr: null,
          countryName: null,
          countryNameAr: null
        })
      ],
      currency: 'EGP'
    })
    expect(el().querySelector('.branches__name span')?.textContent).toBe('—')
    const t = text(el())
    expect(t).toContain('City —')
    expect(t).toContain('Governorate —')
    expect(t).toContain('Country —')
    expect(t).not.toContain('null')
  })

  it('falls back to the other language for a half-null place', async () => {
    await render(fixture, {
      branches: [makeBranch({ cityNameAr: null, cityName: 'Giza' })],
      currency: 'EGP'
    })
    expect(text(el())).toContain('City Giza')
  })

  it('shows its own empty state without branches', async () => {
    await render(fixture, { branches: [], currency: 'EGP' })
    expect(text(el())).toContain('This restaurant has no branches.')
  })

  it('shows name, address, phone, place, main and the four flags as text', async () => {
    await render(fixture, { branches: [makeBranch()], currency: 'EGP' })
    const t = text(el())
    expect(t).toContain('Main branch')
    expect(t).toContain('1 Nile St')
    expect(t).toContain('Phone number 0100000000')
    expect(t).toContain('Alternative phone number Not available')
    expect(t).toContain('City Cairo')
    expect(t).toContain('Governorate Cairo Gov')
    expect(t).toContain('Country Egypt')
    expect(t).toContain('Online ordering disabled No')
    expect(t).toContain('Pickup disabled Yes')
    expect(t).toContain('Delivery disabled No')
    expect(t).toContain('Busy No')
  })

  it('marks a disabled branch', async () => {
    await render(fixture, {
      branches: [makeBranch({ isMain: false, isDisabled: true })]
    })
    expect(el().querySelector('.chip')?.textContent).toContain('Disabled')
  })

  it('formats the delivery fee with the restaurant currency and 2 decimals', async () => {
    await render(fixture, { branches: [makeBranch()], currency: 'EGP' })
    expect(text(el())).toContain('Delivery fee 15.00 EGP')
    expect(text(el())).toContain('Maximum delivery distance (km) 8 km')
  })

  it('shows a fee of 0 when the fee service is off whatever is stored', async () => {
    await render(fixture, {
      branches: [
        makeBranch({
          delivery: {
            enableDeliveryAmountService: false,
            deliveryServiceAmount: 25,
            maximumDeliveryDistance: 500
          }
        })
      ],
      currency: 'SAR'
    })
    const t = text(el())
    expect(t).toContain('0.00 SAR')
    expect(t).not.toContain('25.00')
    expect(t).toContain('Delivery fee service is off')
    expect(t).toContain('0.5 km')
  })

  it('renders the working hours of the branch (seven rows)', async () => {
    await render(fixture, { branches: [makeBranch()] })
    expect(el().querySelectorAll('.hours__row')).toHaveLength(7)
  })

  it('puts a marker for a branch with coordinates', async () => {
    await render(fixture, { branches: [makeBranch()] })
    expect(adapter.markers.at(-1)).toEqual({
      latitude: 30.05,
      longitude: 31.23
    })
  })

  it('shows the no-location state and no marker for null coordinates', async () => {
    await render(fixture, {
      branches: [makeBranch({ latitude: null, longitude: null })]
    })
    expect(text(el())).toContain('This branch has no location set.')
    expect(adapter.markers.filter((m) => m !== null)).toHaveLength(0)
  })

  it('has no editing control in view mode', async () => {
    await render(fixture, { branches: [makeBranch()], mode: 'view' })
    expect(hasEditingControl(el())).toBe(false)
  })

  it('keeps every read-only detail visible in edit mode beside the edit slot', async () => {
    TestBed.resetTestingModule()
    const factory: MapAdapterFactory = () => Promise.resolve(adapter)
    const host = await setupComponent(HostComponent, [
      { provide: MAP_ADAPTER_FACTORY, useValue: factory }
    ])
    await render(host, {})
    const root: HTMLElement = host.nativeElement
    expect(root.querySelector('.edit-slot')?.textContent).toBe('edit b1')
    const t = text(root)
    expect(t).toContain('Main branch')
    expect(t).toContain('1 Nile St')
    expect(t).toContain('Phone number 0100000000')
    expect(t).toContain('City Cairo')
    expect(t).toContain('Governorate Cairo Gov')
    expect(t).toContain('Country Egypt')
    expect(t).toContain('Pickup disabled Yes')
    expect(t).toContain('Delivery fee 15.00 EGP')
    expect(t).toContain('Maximum delivery distance (km) 8 km')
    expect(root.querySelectorAll('.hours__row')).toHaveLength(7)
    expect(root.querySelector('app-zones-map')).not.toBeNull()
  })
})
