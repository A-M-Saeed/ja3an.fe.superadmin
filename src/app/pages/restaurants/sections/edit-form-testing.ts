/// <reference types="jest" />
import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { TranslocoTestingModule } from '@jsverse/transloco'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { EditStore, type SectionState } from '../edit/edit.store'
import type { GrantEditApi } from '../edit/grant-edit-api.types'

/** Test helpers for the edit form specs (not part of the app). */

export const IDLE: SectionState = {
  status: 'pristine',
  message: null,
  fieldErrors: {}
}

/** A fake `EditStore` that runs the save callback against `api`. */
export function makeFakeEdit(api: Record<string, jest.Mock>) {
  const states = signal<Record<string, SectionState>>({})
  return {
    states,
    sectionState: (key: string) =>
      signal(states()[key] ?? IDLE).asReadonly() as never,
    fieldError: (key: string, f: string) =>
      signal(states()[key]?.fieldErrors[f] ?? null),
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
}

export async function setupForm<T>(
  component: new () => T,
  edit: object,
  inputs: Record<string, unknown>,
  extra: unknown[] = []
): Promise<ComponentFixture<T>> {
  await TestBed.configureTestingModule({
    imports: [
      component,
      TranslocoTestingModule.forRoot({
        langs: { en, ar },
        translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
      })
    ],
    providers: [
      provideNoopAnimations(),
      { provide: EditStore, useValue: edit },
      ...(extra as never[])
    ]
  }).compileComponents()
  const fixture = TestBed.createComponent(component)
  for (const [k, v] of Object.entries(inputs)) {
    fixture.componentRef.setInput(k, v)
  }
  await settle(fixture)
  return fixture
}

export async function settle(
  fixture: ComponentFixture<unknown>
): Promise<void> {
  for (let i = 0; i < 3; i++) {
    fixture.detectChanges()
    await fixture.whenStable()
  }
}

export async function typeInto(
  fixture: ComponentFixture<unknown>,
  el: HTMLInputElement,
  value: string
): Promise<void> {
  el.value = value
  el.dispatchEvent(new Event('input'))
  await settle(fixture)
}

export function buttonByText(
  root: HTMLElement,
  label: string
): HTMLButtonElement {
  const b = Array.from(root.querySelectorAll('button')).find((x) =>
    (x.textContent ?? '').includes(label)
  )
  if (!b) throw new Error(`no button "${label}"`)
  return b
}
