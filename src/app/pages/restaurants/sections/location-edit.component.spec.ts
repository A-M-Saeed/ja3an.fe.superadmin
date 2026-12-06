import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { Subject } from 'rxjs'
import {
  MAP_ADAPTER_FACTORY,
  type MapAdapter,
  type MapPoint
} from '@shared/components/zones-map/map-adapter'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { EditStore, type SectionState } from '../edit/edit.store'
import type { GrantEditApi } from '../edit/grant-edit-api.types'
import type { Branch } from '../restaurant-details.types'
import { LocationEditComponent } from './location-edit.component'

class FakeMapAdapter implements MapAdapter {
  readonly clicks = new Subject<MapPoint>()
  readonly clicked$ = this.clicks.asObservable()
  readonly markers: (MapPoint | null)[] = []
  setView = jest.fn()
  fitBounds = jest.fn()
  drawPolygons = jest.fn()
  setMarker = (p: MapPoint | null) => this.markers.push(p)
  moveMarker = (p: MapPoint) => this.markers.push(p)
  destroy = jest.fn()
  get marker(): MapPoint | null {
    return this.markers[this.markers.length - 1] ?? null
  }
}

const branch = (over: Partial<Branch> = {}): Branch =>
  ({
    id: 'b1',
    name: 'Main',
    address: '1 Road',
    addressAr: null,
    latitude: 30.05,
    longitude: 31.23,
    deliveryZones: [],
    ...over
  }) as Branch

const IDLE: SectionState = {
  status: 'pristine',
  message: null,
  fieldErrors: {}
}

describe('LocationEditComponent', () => {
  let fixture: ComponentFixture<LocationEditComponent>
  let adapter: FakeMapAdapter
  const state = signal<SectionState>(IDLE)
  const api = { updateBranchLocation: jest.fn() }
  const edit = {
    sectionState: () => state,
    fieldError: (_k: string, f: string) =>
      signal(state().fieldErrors[f] ?? null),
    markDirty: jest.fn(),
    markPristine: jest.fn(),
    save: jest.fn(
      (
        _key: string,
        _target: string,
        call: (a: GrantEditApi, id: string) => unknown
      ) => {
        call(api as unknown as GrantEditApi, 'g1')
        return Promise.resolve(true)
      }
    )
  }
  const el = (): HTMLElement => fixture.nativeElement
  const input = (name: 'lat' | 'lng'): HTMLInputElement =>
    el().querySelector<HTMLInputElement>(`#${name}-b1`)!
  const text = (): string => el().textContent ?? ''

  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges()
      await fixture.whenStable()
    }
  }

  async function setup(b: Branch): Promise<void> {
    adapter = new FakeMapAdapter()
    state.set(IDLE)
    jest.clearAllMocks()
    await TestBed.configureTestingModule({
      imports: [
        LocationEditComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        { provide: EditStore, useValue: edit },
        { provide: MAP_ADAPTER_FACTORY, useValue: async () => adapter }
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(LocationEditComponent)
    fixture.componentRef.setInput('branch', b)
    await settle()
  }

  async function type(el: HTMLInputElement, value: string): Promise<void> {
    el.value = value
    el.dispatchEvent(new Event('input'))
    await settle()
  }

  const saveButton = (): HTMLButtonElement =>
    el().querySelector<HTMLButtonElement>('button[type="submit"]')!

  it('starts with the branch point in the fields and on the map', async () => {
    await setup(branch())
    expect(input('lat').value).toBe('30.05')
    expect(input('lng').value).toBe('31.23')
    expect(adapter.marker).toEqual({ latitude: 30.05, longitude: 31.23 })
    expect(saveButton().disabled).toBe(true)
  })

  it('starts empty with no marker for a branch without coordinates', async () => {
    await setup(branch({ latitude: null, longitude: null }))
    expect(input('lat').value).toBe('')
    expect(adapter.marker).toBeNull()
    expect(el().querySelector('[data-testid="location-empty"]')).not.toBeNull()
  })

  it('a map click inside Egypt moves the marker and fills both fields', async () => {
    await setup(branch({ latitude: null, longitude: null }))
    adapter.clicks.next({ latitude: 30.5, longitude: 31.5 })
    await settle()
    expect(input('lat').value).toBe('30.5')
    expect(input('lng').value).toBe('31.5')
    expect(adapter.marker).toEqual({ latitude: 30.5, longitude: 31.5 })
    expect(el().querySelector('[data-testid="location-empty"]')).toBeNull()
    expect(edit.markDirty).toHaveBeenCalled()
    expect(saveButton().disabled).toBe(false)
  })

  it('typing a valid latitude or longitude moves the marker', async () => {
    await setup(branch())
    await type(input('lat'), '29.9')
    expect(adapter.marker).toEqual({ latitude: 29.9, longitude: 31.23 })
    await type(input('lng'), '32')
    expect(adapter.marker).toEqual({ latitude: 29.9, longitude: 32 })
    expect(input('lat').value).toBe('29.9')
  })

  it('a click outside Egypt is rejected: message, last point kept, no request', async () => {
    await setup(branch())
    adapter.clicks.next({ latitude: 48.85, longitude: 2.35 })
    await settle()
    expect(text()).toContain('The location must be inside Egypt.')
    expect(input('lat').value).toBe('30.05')
    expect(input('lng').value).toBe('31.23')
    expect(adapter.marker).toEqual({ latitude: 30.05, longitude: 31.23 })
    expect(edit.save).not.toHaveBeenCalled()
  })

  it('a typed point outside Egypt is rejected, blocks Save and reverts on blur', async () => {
    await setup(branch())
    await type(input('lat'), '29.9')
    await type(input('lng'), '2.35')
    expect(text()).toContain('The location must be inside Egypt.')
    expect(adapter.marker).toEqual({ latitude: 29.9, longitude: 31.23 })
    expect(saveButton().disabled).toBe(true)
    input('lng').dispatchEvent(new Event('blur'))
    await settle()
    expect(input('lng').value).toBe('31.23')
    expect(text()).not.toContain('The location must be inside Egypt.')
    expect(edit.save).not.toHaveBeenCalled()
  })

  it('shows a number error for text and an out-of-range latitude', async () => {
    await setup(branch())
    await type(input('lat'), 'abc')
    expect(text()).toContain('Enter a valid number.')
    await type(input('lat'), '95')
    expect(text()).toContain('The latitude must be between -90 and 90.')
    expect(saveButton().disabled).toBe(true)
  })

  it('Save sends the point and re-sends the addresses', async () => {
    await setup(branch())
    adapter.clicks.next({ latitude: 30.5, longitude: 31.5 })
    await settle()
    saveButton().click()
    await settle()
    expect(edit.save).toHaveBeenCalledWith(
      'location:b1',
      'branch',
      expect.any(Function)
    )
    expect(api.updateBranchLocation).toHaveBeenCalledWith('g1', 'b1', {
      latitude: 30.5,
      longitude: 31.5,
      address: '1 Road',
      addressAr: null
    })
  })

  it('shows the server OutsideEgypt message inline', async () => {
    await setup(branch())
    state.set({
      status: 'error',
      message: 'The location must be inside Egypt.',
      fieldErrors: {}
    })
    await settle()
    expect(
      el().querySelector('[data-testid="location-server-error"]')?.textContent
    ).toContain('The location must be inside Egypt.')
  })

  it('discard puts the saved point back and marks the form pristine', async () => {
    await setup(branch())
    adapter.clicks.next({ latitude: 30.5, longitude: 31.5 })
    await settle()
    const buttons = el().querySelectorAll<HTMLButtonElement>(
      '.loc__actions button'
    )
    buttons[1].click()
    await settle()
    expect(input('lat').value).toBe('30.05')
    expect(adapter.marker).toEqual({ latitude: 30.05, longitude: 31.23 })
    expect(edit.markPristine).toHaveBeenCalledWith('location:b1')
  })

  it('follows the saved branch after a save', async () => {
    await setup(branch())
    adapter.clicks.next({ latitude: 30.5, longitude: 31.5 })
    await settle()
    fixture.componentRef.setInput(
      'branch',
      branch({ latitude: 30.5, longitude: 31.5 })
    )
    state.set({ status: 'saved', message: null, fieldErrors: {} })
    await settle()
    expect(input('lat').value).toBe('30.5')
    expect(edit.markPristine).toHaveBeenCalled()
  })

  it('an emptied field is invalid: error, Save disabled, reverts on blur', async () => {
    await setup(branch())
    await type(input('lat'), '30.5')
    expect(saveButton().disabled).toBe(false)
    await type(input('lng'), '')
    expect(text()).toContain('Enter a valid number.')
    expect(saveButton().disabled).toBe(true)
    input('lng').dispatchEvent(new Event('blur'))
    await settle()
    expect(input('lng').value).toBe('31.23')
  })

  it('accepts Arabic-Indic digits', async () => {
    await setup(branch())
    await type(input('lat'), '٣٠.٥')
    expect(adapter.marker).toEqual({ latitude: 30.5, longitude: 31.23 })
  })
})
