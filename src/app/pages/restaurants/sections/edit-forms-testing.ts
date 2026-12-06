import { Type, computed, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { Observable, firstValueFrom } from 'rxjs'
import { LookupsStore } from '@core/lookups/lookups.store'
import { buildOptions } from '@core/lookups/lookup-labels'
import { ConfirmService } from '@shared/services/confirm.service'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import {
  EditStore,
  type DirtyInfo,
  type SectionState
} from '../edit/edit.store'
import type { EditResponse } from '../edit/grant-edit-api.types'
import { RestaurantDetailsStore } from '../restaurant-details.store'
import type { Basics, Settings } from '../restaurant-details.types'
import { makeBasics, makeSettings } from '../restaurants-testing'

/** Fakes shared by the specs of the Basics, logo, ordering and settings forms. */

const ITEMS = {
  cuisines: [
    { code: 'italian', nameAr: 'إيطالي', nameEn: 'Italian' },
    { code: 'cafe', nameAr: 'مقهى', nameEn: 'Cafe' }
  ],
  priceRanges: [
    { code: '$', nameAr: 'رخيص', nameEn: 'Cheap' },
    { code: '$$', nameAr: 'متوسط', nameEn: 'Moderate' }
  ]
}

const IDLE: SectionState = {
  status: 'pristine',
  message: null,
  fieldErrors: {}
}

export interface EditHarness<T> {
  fixture: ComponentFixture<T>
  /** Section states by key (set `status`, `message`, `fieldErrors`). */
  states: Record<string, ReturnType<typeof signal<SectionState>>>
  api: Record<string, jest.Mock>
  confirm: jest.Mock
  save: jest.Mock
  markDirty: jest.Mock<void, [string, DirtyInfo]>
  markPristine: jest.Mock
  basics: ReturnType<typeof signal<Basics>>
  settings: ReturnType<typeof signal<Settings>>
  details: {
    refreshOnLogoError: jest.Mock
    refresh: jest.Mock
  }
}

export async function setupEditForm<T>(
  component: Type<T>,
  opts: { basics?: Basics; settings?: Settings; save?: boolean } = {}
): Promise<EditHarness<T>> {
  const states: EditHarness<T>['states'] = {}
  const stateOf = (key: string) => (states[key] ??= signal<SectionState>(IDLE))
  const basics = signal(opts.basics ?? makeBasics())
  const settings = signal(opts.settings ?? makeSettings())
  const api: Record<string, jest.Mock> = {
    updateBasics: jest.fn(),
    updateOrderingSettings: jest.fn(),
    updateSettings: jest.fn(),
    uploadLogo: jest.fn()
  }
  const confirm = jest.fn().mockResolvedValue(true)
  const markDirty = jest.fn<void, [string, DirtyInfo]>()
  const markPristine = jest.fn()
  // Calls the form's callback with the fake API, like the real store does.
  const save = jest.fn(
    async (
      _key: string,
      _target: string,
      call: (api: unknown, grantId: string) => Observable<EditResponse<unknown>>
    ) => {
      await firstValueFrom(call(api, 'g1'))
      return true
    }
  )
  const details = { refreshOnLogoError: jest.fn(), refresh: jest.fn() }
  await TestBed.configureTestingModule({
    imports: [
      component,
      TranslocoTestingModule.forRoot({
        langs: { en, ar },
        preloadLangs: true,
        translocoConfig: {
          availableLangs: ['en', 'ar'],
          defaultLang: 'en',
          reRenderOnLangChange: true
        }
      })
    ],
    providers: [
      provideNoopAnimations(),
      {
        provide: EditStore,
        useValue: {
          sectionState: (k: string) => stateOf(k),
          fieldError: (k: string, f: string) =>
            computed(() => stateOf(k)().fieldErrors[f] ?? null),
          markDirty,
          markPristine,
          save
        }
      },
      {
        provide: RestaurantDetailsStore,
        useValue: {
          basics,
          settings,
          refreshOnLogoError: details.refreshOnLogoError,
          refresh: details.refresh
        }
      },
      {
        provide: LookupsStore,
        useValue: {
          options: (kind: 'cuisines' | 'priceRanges', code?: string | null) =>
            buildOptions(ITEMS[kind], 'en', code)
        }
      },
      { provide: ConfirmService, useValue: { confirm } }
    ]
  }).compileComponents()
  const fixture = TestBed.createComponent(component)
  fixture.detectChanges()
  await fixture.whenStable()
  fixture.detectChanges()
  return {
    fixture,
    states,
    api,
    confirm,
    save,
    markDirty,
    markPristine,
    basics,
    settings,
    details
  }
}

/** Types into an input or textarea and fires `input`. */
export function type(root: HTMLElement, selector: string, value: string): void {
  const el = root.querySelector<HTMLInputElement | HTMLTextAreaElement>(
    selector
  )
  if (!el) throw new Error(`no element for ${selector}`)
  el.value = value
  el.dispatchEvent(new Event('input'))
}

export async function settle<T>(fixture: ComponentFixture<T>): Promise<void> {
  fixture.detectChanges()
  await fixture.whenStable()
  fixture.detectChanges()
}

/** The Save and Discard buttons of the form's save bar. */
export function saveBar(root: HTMLElement): {
  save: HTMLButtonElement
  reset: HTMLButtonElement
} {
  const [save, reset] = Array.from(
    root.querySelectorAll<HTMLButtonElement>('app-form-save-bar button')
  )
  return { save, reset }
}

export const okResponse = <S>(section: S): Observable<EditResponse<S>> =>
  new Observable((s) => {
    s.next({ section, expiresAt: '2026-01-16T12:00:00Z' })
    s.complete()
  })
