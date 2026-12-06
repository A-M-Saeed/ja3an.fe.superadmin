import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco'
import { AutoComplete } from 'primeng/autocomplete'
import { MultiSelect } from 'primeng/multiselect'
import type { RestaurantOption } from '@core/restaurant-options/restaurant-options-api.types'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { RestaurantPickerComponent } from './restaurant-picker.component'

const opt = (
  id: string,
  nameEn: string,
  over: Partial<RestaurantOption> = {}
): RestaurantOption => ({
  id,
  nameEn,
  nameAr: null,
  isActive: true,
  currency: 'EGP',
  branchCount: 0,
  ...over
})

const LIST = [
  opt('a', 'Alpha'),
  opt('b', 'Beta', { nameAr: 'بيتا' }),
  opt('c', 'Gamma Closed', { isActive: false })
]

interface Internals {
  typed(): string
  items(): { id: string; label: string; isActive: boolean }[]
  onTyped(value: unknown): void
  onPick(item: { id: string }): void
  onFilter(ids: string[] | null): void
}

describe('RestaurantPickerComponent', () => {
  let fixture: ComponentFixture<RestaurantPickerComponent>
  const el = (): HTMLElement => fixture.nativeElement
  const cmp = (): Internals => fixture.componentInstance as unknown as Internals

  async function settle(): Promise<void> {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        RestaurantPickerComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [provideNoopAnimations()]
    }).compileComponents()
    fixture = TestBed.createComponent(RestaurantPickerComponent)
    fixture.componentRef.setInput('restaurants', LIST)
    await settle()
  })

  it('blocks the 51st-style pick over the cap and announces it', async () => {
    fixture.componentRef.setInput('maxSelected', 2)
    fixture.componentRef.setInput('selectedIds', ['a', 'b'])
    await settle()
    cmp().onPick({ id: 'c' })
    await settle()
    expect(fixture.componentInstance.selectedIds()).toEqual(['a', 'b'])
    const live = el().querySelector('.picker__limit')
    expect(live?.getAttribute('aria-live')).toBe('polite')
    expect(live?.textContent).toContain('2')
    cmp().onFilter(['a', 'b', 'c'])
    expect(fixture.componentInstance.selectedIds()).toEqual(['a', 'b'])
  })

  it('renders the search box and the filter over the full list', () => {
    expect(fixture.debugElement.query(By.directive(AutoComplete))).toBeTruthy()
    const filter = fixture.debugElement.query(By.directive(MultiSelect))
      .componentInstance as MultiSelect
    expect(filter.options).toHaveLength(3)
  })

  it('attaches both overlays to the body so they float over the page', () => {
    const search = fixture.debugElement.query(By.directive(AutoComplete))
      .componentInstance as AutoComplete
    const filter = fixture.debugElement.query(By.directive(MultiSelect))
      .componentInstance as MultiSelect
    expect(search.appendTo()).toBe('body')
    expect(filter.appendTo()).toBe('body')
  })

  it('labels inactive restaurants in the filter list', () => {
    const items = cmp().items()
    expect(items.find((i) => i.id === 'c')?.isActive).toBe(false)
    expect(items.find((i) => i.id === 'a')?.isActive).toBe(true)
  })

  it('a search pick selects the restaurant in the filter too', async () => {
    cmp().onPick({ id: 'b' })
    await settle()
    expect(fixture.componentInstance.selectedIds()).toEqual(['b'])
    const filter = fixture.debugElement.query(By.directive(MultiSelect))
      .componentInstance as MultiSelect
    expect(filter.modelValue()).toEqual(['b'])
    expect(el().querySelector('.picker__chip')?.textContent).toContain('Beta')
  })

  it('a filter change shows in the selected list and keeps the search box clean', async () => {
    cmp().onFilter(['a', 'c'])
    await settle()
    expect(fixture.componentInstance.selectedIds()).toEqual(['a', 'c'])
    const chips = Array.from(el().querySelectorAll('.picker__chip')).map((c) =>
      (c.textContent ?? '').replace(/\s+/g, ' ').trim()
    )
    expect(chips).toEqual(['Alpha', 'Gamma ClosedInactive'])
    expect(cmp().typed()).toBe('')
  })

  it('picking clears the typed text and does not duplicate a selection', async () => {
    cmp().onPick({ id: 'a' })
    cmp().onPick({ id: 'a' })
    expect(fixture.componentInstance.selectedIds()).toEqual(['a'])
    expect(fixture.componentInstance.searchText()).toBe('')
  })

  it('removing a chip updates the shared selection', async () => {
    cmp().onFilter(['a', 'b'])
    await settle()
    ;(el().querySelector('.picker__chip') as HTMLButtonElement).click()
    await settle()
    expect(fixture.componentInstance.selectedIds()).toEqual(['b'])
  })

  it('emits the trimmed typed query without any other side effect', async () => {
    const auto = fixture.debugElement.query(By.directive(AutoComplete))
    auto.triggerEventHandler('ngModelChange', '  alp ')
    expect(fixture.componentInstance.searchText()).toBe('alp')
    auto.triggerEventHandler('ngModelChange', '   ')
    expect(fixture.componentInstance.searchText()).toBe('')
  })

  it('shows the suggestions given by the caller', async () => {
    fixture.componentRef.setInput('suggestions', [LIST[2]])
    await settle()
    const auto = fixture.debugElement.query(By.directive(AutoComplete))
      .componentInstance as AutoComplete
    expect(auto.suggestions).toEqual([
      { id: 'c', label: 'Gamma Closed', alt: '', isActive: false }
    ])
  })

  it('uses the Arabic name in Arabic and falls back to the other language', async () => {
    TestBed.inject(TranslocoService).setActiveLang('ar')
    await settle()
    const labels = cmp()
      .items()
      .map((i) => i.label)
    expect(labels).toEqual(['Alpha', 'بيتا', 'Gamma Closed'])
  })

  it('clears the search box when the parent resets searchText', async () => {
    fixture.componentRef.setInput('searchText', 'bur')
    await settle()
    expect(cmp().typed()).toBe('bur')
    fixture.componentRef.setInput('searchText', '')
    await settle()
    expect(cmp().typed()).toBe('')
    const input = el().querySelector('input[type="text"]') as HTMLInputElement
    expect(input.value).toBe('')
  })

  it('keeps a trailing space the user typed', async () => {
    cmp().onTyped('bur ')
    await settle()
    expect(cmp().typed()).toBe('bur ')
  })

  it('clears the autocomplete loading spinner after the search', async () => {
    window.matchMedia ??= jest.fn().mockReturnValue({
      matches: false,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn()
    })
    const ac = fixture.debugElement.query(By.directive(AutoComplete))
      .componentInstance as AutoComplete
    ac.search(new Event('input'), 'al', 'input')
    expect(ac.loading).toBe(true)
    await settle()
    expect(ac.loading).toBe(false)
  })

  it('retranslates the "N selected" label on a runtime language switch', async () => {
    fixture.componentRef.setInput('selectedIds', ['a', 'b'])
    await settle()
    const label = (): string =>
      (el().querySelector('.p-multiselect-label')?.textContent ?? '').trim()
    expect(label()).toBe('2 selected')
    TestBed.inject(TranslocoService).setActiveLang('ar')
    await settle()
    expect(label()).toBe('2 محدد')
    TestBed.inject(TranslocoService).setActiveLang('en')
    await settle()
    expect(label()).toBe('2 selected')
  })
})
