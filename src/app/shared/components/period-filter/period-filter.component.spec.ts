import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { Select } from 'primeng/select'
import { todayInCairo, addDays } from '@core/time/cairo-time'
import { Period, periodFor } from '@shared/models/period'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { PeriodFilterComponent } from './period-filter.component'

/** Protected members the spec drives like the template does. */
interface Internals {
  choose(value: string): void
  onDraft(value: Date[] | null): void
  apply(): void
  cancel(): void
}

function day(value: string): Date {
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, m - 1, d)
}

describe('PeriodFilterComponent', () => {
  let fixture: ComponentFixture<PeriodFilterComponent>
  const el = (): HTMLElement => fixture.nativeElement
  const api = (): Internals => fixture.componentInstance as unknown as Internals
  const period = (): Period => fixture.componentInstance.period()
  const error = (): string | null =>
    el().querySelector('.pf__error')?.textContent?.trim() ?? null

  async function settle(): Promise<void> {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        PeriodFilterComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [provideNoopAnimations()]
    }).compileComponents()
    fixture = TestBed.createComponent(PeriodFilterComponent)
    fixture.componentRef.setInput('period', periodFor('30d'))
    await settle()
  })

  it('offers the five presets', () => {
    const labels = Array.from(
      el().querySelectorAll('p-selectbutton .p-togglebutton-label')
    ).map((b) => b.textContent?.trim())
    expect(labels).toEqual(
      expect.arrayContaining([
        'Today',
        'Last 7 days',
        'Last 30 days',
        'This month',
        'Custom'
      ])
    )
    expect(el().querySelector('p-select')).not.toBeNull()
  })

  it('floats the custom range panel and the narrow select over the page', async () => {
    const select = fixture.debugElement.query(By.directive(Select))
      .componentInstance as Select
    expect(select.appendTo()).toBe('body')
    api().choose('custom')
    await settle()
    // The panel sits in a zero-height anchor: opening it pushes nothing down.
    expect(el().querySelector('.pf__anchor > .pf__panel')).not.toBeNull()
  })

  it('applies a preset immediately from the Cairo today', async () => {
    api().choose('7d')
    await settle()
    const today = todayInCairo()
    expect(period()).toEqual({
      preset: '7d',
      range: { from: addDays(today, -6), to: today }
    })
    expect(el().querySelector('.pf__panel')).toBeNull()
  })

  it('Custom opens the panel without changing the period', async () => {
    const before = period()
    api().choose('custom')
    await settle()
    expect(el().querySelector('.pf__panel')).not.toBeNull()
    expect(el().querySelector('p-datepicker')).not.toBeNull()
    expect(period()).toBe(before)
  })

  it('commits a valid custom range only on Apply', async () => {
    const today = todayInCairo()
    const from = addDays(today, -10)
    const to = addDays(today, -3)
    api().choose('custom')
    await settle()
    api().onDraft([day(from), day(to)])
    await settle()
    expect(period().preset).toBe('30d')
    api().apply()
    await settle()
    expect(period()).toEqual({ preset: 'custom', range: { from, to } })
    expect(el().querySelector('.pf__panel')).toBeNull()
    expect(error()).toBeNull()
  })

  it('accepts a single day', async () => {
    const d = addDays(todayInCairo(), -1)
    api().choose('custom')
    api().onDraft([day(d), day(d)])
    api().apply()
    await settle()
    expect(period().range).toEqual({ from: d, to: d })
  })

  it('a start date alone means that single day', async () => {
    const d = addDays(todayInCairo(), -2)
    api().choose('custom')
    api().onDraft([day(d), null] as unknown as Date[])
    api().apply()
    await settle()
    expect(error()).toBeNull()
    expect(period()).toEqual({ preset: 'custom', range: { from: d, to: d } })
  })

  it('clicking Custom while it is applied reopens the panel', async () => {
    const t = todayInCairo()
    fixture.componentRef.setInput(
      'period',
      periodFor('custom', { from: addDays(t, -5), to: addDays(t, -2) })
    )
    await settle()
    expect(el().querySelector('.pf__panel')).toBeNull()
    const buttons = el().querySelectorAll<HTMLElement>(
      '.pf__presets p-togglebutton'
    )
    buttons[buttons.length - 1].click()
    await settle()
    expect(el().querySelector('.pf__panel')).not.toBeNull()
  })

  it('moves focus into the picker when the panel opens', async () => {
    const host = el()
    document.body.appendChild(host)
    try {
      api().choose('custom')
      await settle()
      await new Promise((r) => setTimeout(r, 20))
      expect(
        host.querySelector('.pf__panel')?.contains(document.activeElement)
      ).toBe(true)
    } finally {
      host.remove()
    }
  })

  it.each([
    ['nothing picked', () => null, 'Choose both'],
    [
      'end before start',
      (t: string) => [day(addDays(t, -1)), day(addDays(t, -5))],
      'cannot be before the start'
    ],
    [
      'future end',
      (t: string) => [day(addDays(t, -1)), day(addDays(t, 2))],
      'cannot be in the future'
    ],
    [
      'too long',
      (t: string) => [day(addDays(t, -400)), day(t)],
      'longer than 366 days'
    ]
  ])(
    'shows %s inline and keeps the previous period',
    async (_n, draft, text) => {
      const before = period()
      api().choose('custom')
      api().onDraft(draft(todayInCairo()) as Date[])
      api().apply()
      await settle()
      expect(error()).toContain(text)
      expect(period()).toBe(before)
      expect(el().querySelector('.pf__panel')).not.toBeNull()
    }
  )

  it('Cancel closes the panel, clears the error and keeps the period', async () => {
    const before = period()
    api().choose('custom')
    api().onDraft(null)
    api().apply()
    await settle()
    expect(error()).not.toBeNull()
    api().cancel()
    await settle()
    expect(el().querySelector('.pf__panel')).toBeNull()
    expect(error()).toBeNull()
    expect(period()).toBe(before)
  })

  it('shows a server range error inline', async () => {
    fixture.componentRef.setInput('serverErrorCode', 'SuperAdmin.Range.TooLong')
    await settle()
    expect(error()).toContain('longer than 366 days')
  })

  it('shows the applied range with Latin digits', () => {
    const { from } = period().range
    const [y, m, d] = from.split('-')
    expect(el().querySelector('.pf__range')?.textContent).toContain(
      `${d}/${m}/${y}`
    )
  })
})
