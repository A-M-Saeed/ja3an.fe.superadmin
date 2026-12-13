import { ComponentFixture, TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { StatTileComponent } from './stat-tile.component'

describe('StatTileComponent', () => {
  let fixture: ComponentFixture<StatTileComponent>
  const el = (): HTMLElement => fixture.nativeElement

  async function render(inputs: Record<string, unknown>): Promise<void> {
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
        StatTileComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(StatTileComponent)
  })

  it('labels the tile and formats money with the currency', async () => {
    await render({ label: 'Total incl. VAT', value: 1234.5, currency: 'EGP' })
    const group = el().querySelector('[role="group"]')!
    const label = el().querySelector('.tile__label')!
    expect(group.getAttribute('aria-labelledby')).toBe(label.id)
    expect(el().querySelector('.tile__value')?.textContent?.trim()).toBe(
      '1,234.50 EGP'
    )
  })

  it('formats a plain number and shows a string as given', async () => {
    await render({ label: 'Restaurants', value: 12345 })
    expect(el().querySelector('.tile__value')?.textContent?.trim()).toBe(
      '12,345'
    )
    await render({ value: '3 of 5' })
    expect(el().querySelector('.tile__value')?.textContent?.trim()).toBe(
      '3 of 5'
    )
  })

  it('keeps the value left-to-right unless valueDir is auto', async () => {
    await render({ label: 'L', value: '3 of 5' })
    expect(el().querySelector('bdi')?.getAttribute('dir')).toBe('ltr')
    await render({ value: '3 of 5', valueDir: 'auto' })
    expect(el().querySelector('bdi')?.getAttribute('dir')).toBe('auto')
  })

  it('shows the hint', async () => {
    await render({ label: 'L', value: 1, hint: 'Excludes failed' })
    expect(el().querySelector('.tile__hint')?.textContent).toBe(
      'Excludes failed'
    )
  })

  it('shows a skeleton while loading', async () => {
    await render({ label: 'L', status: 'loading' })
    expect(el().querySelector('p-skeleton')).not.toBeNull()
    expect(el().querySelector('.tile__value')).toBeNull()
    expect(
      el().querySelector('[role="group"]')?.getAttribute('aria-busy')
    ).toBe('true')
  })

  it('shows the error with Retry and emits retry', async () => {
    await render({ label: 'L', status: 'error', errorCode: 'Server' })
    expect(el().querySelector('[role="alert"]')?.textContent).toContain(
      'The server hit a problem'
    )
    const spy = jest.fn()
    fixture.componentInstance.retry.subscribe(spy)
    el().querySelector<HTMLButtonElement>('button')!.click()
    expect(spy).toHaveBeenCalledTimes(1)
  })
})
