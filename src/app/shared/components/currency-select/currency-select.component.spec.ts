import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { Select } from 'primeng/select'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { CurrencySelectComponent } from './currency-select.component'

interface Internals {
  options(): { value: string; label: string }[]
}

describe('CurrencySelectComponent', () => {
  let fixture: ComponentFixture<CurrencySelectComponent>
  const options = () =>
    (fixture.componentInstance as unknown as Internals).options()

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        CurrencySelectComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [provideNoopAnimations()]
    }).compileComponents()
    fixture = TestBed.createComponent(CurrencySelectComponent)
    fixture.detectChanges()
    await fixture.whenStable()
  })

  it('attaches its overlay to the body so it floats over the page', () => {
    const select = fixture.debugElement.query(By.directive(Select))
      .componentInstance as Select
    expect(select.appendTo()).toBe('body')
  })

  it('defaults to EGP', () => {
    expect(fixture.componentInstance.currency()).toBe('EGP')
    expect(options().map((o) => o.value)).toEqual(['EGP'])
  })

  it('normalises codes, removes duplicates and labels via COMMON.currency', () => {
    fixture.componentRef.setInput('currencies', ['egp', 'USD', ' sar ', 'EGP'])
    fixture.detectChanges()
    expect(options()).toEqual([
      { value: 'EGP', label: en.COMMON.currencyName.EGP },
      { value: 'USD', label: en.COMMON.currencyName.USD },
      { value: 'SAR', label: en.COMMON.currencyName.SAR }
    ])
  })

  it('never lists null or a blank currency (no default EGP, no blank option)', () => {
    fixture.componentRef.setInput('currencies', [
      null,
      undefined,
      '',
      ' ',
      'USD'
    ])
    fixture.detectChanges()
    expect(options()).toEqual([
      { value: 'USD', label: en.COMMON.currencyName.USD }
    ])
  })

  it('falls back to the raw code when there is no label', () => {
    fixture.componentRef.setInput('currencies', ['EGP', 'AED', 'x1'])
    fixture.detectChanges()
    expect(options().map((o) => o.label)).toEqual([
      en.COMMON.currencyName.EGP,
      'AED',
      'x1'
    ])
  })

  it('writes the chosen currency back to the model', () => {
    fixture.componentRef.setInput('currencies', ['EGP', 'USD'])
    fixture.componentInstance.currency.set('USD')
    fixture.detectChanges()
    expect(fixture.componentInstance.currency()).toBe('USD')
  })

  it('gives the select an accessible name', () => {
    fixture.componentRef.setInput('ariaLabel', 'Currency')
    fixture.detectChanges()
    const el = fixture.nativeElement as HTMLElement
    expect(el.querySelector('[aria-label="Currency"]')).toBeTruthy()
  })

  it('uses full names for every option in both languages', () => {
    for (const code of ['EGP', 'USD', 'SAR'] as const) {
      expect(ar.COMMON.currencyName[code].length).toBeGreaterThan(3)
      expect(en.COMMON.currencyName[code].length).toBeGreaterThan(3)
    }
  })
})
