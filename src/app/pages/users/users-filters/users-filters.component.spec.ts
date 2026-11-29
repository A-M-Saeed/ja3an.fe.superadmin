import { firstValueFrom } from 'rxjs'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco'
import { DatePicker } from 'primeng/datepicker'
import { Select } from 'primeng/select'
import type { RestaurantOption } from '@core/restaurant-options/restaurant-options-api.types'
import { todayInCairo } from '@core/time/cairo-time'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import {
  UsersFiltersComponent,
  type UsersFilters
} from './users-filters.component'

const opt = (
  id: string,
  nameEn: string,
  isActive = true
): RestaurantOption => ({
  id,
  nameEn,
  nameAr: null,
  isActive,
  currency: 'EGP',
  branchCount: 0
})

interface Internals {
  restaurantChoices(): { id: string; label: string }[]
  userTypes(): { value: string }[]
  roleChoices(): { value: string }[]
  onSearch(v: string): void
  onRange(v: Date[] | null): void
  patch(c: Partial<UsersFilters>): void
}

describe('UsersFiltersComponent', () => {
  let fixture: ComponentFixture<UsersFiltersComponent>
  const el = (): HTMLElement => fixture.nativeElement
  const cmp = (): Internals => fixture.componentInstance as unknown as Internals

  async function settle(inputs: Record<string, unknown> = {}): Promise<void> {
    for (const [k, v] of Object.entries(inputs)) {
      fixture.componentRef.setInput(k, v)
    }
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        UsersFiltersComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [provideNoopAnimations()]
    }).compileComponents()
    fixture = TestBed.createComponent(UsersFiltersComponent)
  })

  it('limits the search box to 100 characters and trims what it emits', async () => {
    await settle()
    const input = el().querySelector<HTMLInputElement>('#uf-search')!
    expect(input.getAttribute('maxlength')).toBe('100')
    cmp().onSearch('  mona  ')
    await settle()
    expect(fixture.componentInstance.filters()).toEqual({ q: 'mona' })
    cmp().onSearch('   ')
    expect(fixture.componentInstance.filters()).toEqual({})
  })

  it('offers owner, staff and platform user but never customer', async () => {
    await settle()
    expect(
      cmp()
        .userTypes()
        .map((c) => c.value)
    ).toEqual(['RestaurantOwner', 'RestaurantStaff', 'PlatformUser'])
  })

  it('offers all ten role codes', async () => {
    await settle()
    expect(cmp().roleChoices()).toHaveLength(10)
  })

  it('lists every restaurant, labelling inactive ones', async () => {
    await settle({
      restaurants: [opt('a', 'Alpha'), opt('b', 'Beta Closed', false)],
      optionsState: 'ready'
    })
    expect(cmp().restaurantChoices()).toEqual([
      { id: 'a', label: 'Alpha' },
      { id: 'b', label: 'Beta Closed (Inactive)' }
    ])
    const selects = fixture.debugElement
      .queryAll(By.directive(Select))
      .map((d) => d.componentInstance as Select)
    const labels = selects.flatMap((s) =>
      ((s.options ?? []) as { label: string }[]).map((o) => o.label)
    )
    expect(labels).toContain('Beta Closed (Inactive)')
  })

  it('shows a loading state for the restaurant options', async () => {
    await settle({ optionsState: 'loading' })
    expect(el().querySelector('[role="status"]')).not.toBeNull()
    expect(el().querySelector('.uf__error')).toBeNull()
  })

  it('shows Retry when the options load fails and emits retryOptions', async () => {
    const retry = jest.fn()
    fixture.componentInstance.retryOptions.subscribe(retry)
    await settle({ optionsState: 'error', optionsErrorCode: 'Server' })
    const error = el().querySelector('.uf__error')!
    expect(error.textContent).toContain(
      'The restaurant list could not be loaded.'
    )
    error.querySelector<HTMLButtonElement>('button')!.click()
    expect(retry).toHaveBeenCalledTimes(1)
  })

  it('caps the sign-up range at today in Cairo', async () => {
    await settle()
    const picker = fixture.debugElement.query(By.directive(DatePicker))
      .componentInstance as DatePicker
    const max = picker.maxDate as Date
    const [y, m, d] = todayInCairo().split('-').map(Number)
    expect([max.getFullYear(), max.getMonth() + 1, max.getDate()]).toEqual([
      y,
      m,
      d
    ])
  })

  it('applies the sign-up range only when both ends are chosen', async () => {
    await settle()
    cmp().onRange([new Date(2026, 2, 1)])
    expect(fixture.componentInstance.filters()).toEqual({})
    cmp().onRange([new Date(2026, 2, 1), new Date(2026, 2, 9)])
    expect(fixture.componentInstance.filters()).toEqual({
      signedUpFrom: '2026-03-01',
      signedUpTo: '2026-03-09'
    })
    cmp().onRange(null)
    expect(fixture.componentInstance.filters()).toEqual({})
  })

  it('combines filters and omits empty ones', async () => {
    await settle()
    cmp().patch({ userType: 'PlatformUser', isBlocked: false })
    cmp().patch({ roles: ['RestaurantHR'], plan: 'paid' })
    cmp().patch({ plan: undefined })
    expect(fixture.componentInstance.filters()).toEqual({
      userType: 'PlatformUser',
      isBlocked: false,
      roles: ['RestaurantHR']
    })
  })

  it('re-translates choices and the range placeholder on a language switch', async () => {
    await settle()
    const transloco = TestBed.inject(TranslocoService)
    const placeholder = (): string =>
      el().querySelector<HTMLInputElement>('.uf__range input')!.placeholder
    expect(placeholder()).toBe(en.USERS.filters.signUpRange)
    transloco.setActiveLang('ar')
    await firstValueFrom(transloco.load('ar')) // the language file arrives after the switch
    await settle()
    expect(placeholder()).toBe(ar.USERS.filters.signUpRange)
    expect(cmp().userTypes()).toHaveLength(3)
    transloco.setActiveLang('en')
    await firstValueFrom(transloco.load('ar')) // the language file arrives after the switch
    await settle()
    expect(placeholder()).toBe(en.USERS.filters.signUpRange)
    expect(placeholder()).not.toContain('USERS.')
  })

  it('refreshes the latest pickable day when the calendar opens', async () => {
    await settle()
    const picker = fixture.debugElement.query(By.directive(DatePicker))
      .componentInstance as DatePicker
    const before = picker.maxDate as Date
    const tomorrow = new Date(Date.now() + 2 * 86_400_000)
    jest.useFakeTimers({
      now: tomorrow,
      doNotFake: [
        'setTimeout',
        'setInterval',
        'queueMicrotask',
        'nextTick',
        'setImmediate',
        'clearTimeout',
        'clearInterval',
        'clearImmediate'
      ]
    })
    try {
      picker.onShow.emit(new Event('x'))
      fixture.detectChanges()
    } finally {
      jest.useRealTimers()
    }
    expect((picker.maxDate as Date).getTime()).toBeGreaterThan(before.getTime())
  })

  it('emits clearAll before resetting filters so the owner loads once', async () => {
    const order: string[] = []
    fixture.componentInstance.clearAll.subscribe(() => order.push('clearAll'))
    fixture.componentInstance.filters.subscribe(() => order.push('filters'))
    await settle({ filters: { q: 'x', userType: 'RestaurantOwner' } })
    el().querySelector<HTMLButtonElement>('.uf__clear button')!.click()
    expect(order).toEqual(['clearAll', 'filters'])
  })

  it('clears everything, emits clearAll and disables the button when empty', async () => {
    const cleared = jest.fn()
    fixture.componentInstance.clearAll.subscribe(cleared)
    await settle({ filters: { q: 'x', userType: 'RestaurantOwner' } })
    const button = (): HTMLButtonElement =>
      el().querySelector<HTMLButtonElement>('.uf__clear button')!
    expect(button().disabled).toBe(false)
    button().click()
    await settle()
    expect(fixture.componentInstance.filters()).toEqual({})
    expect(cleared).toHaveBeenCalledTimes(1)
    expect(el().querySelector<HTMLInputElement>('#uf-search')!.value).toBe('')
    expect(button().disabled).toBe(true)
  })
})
