import { ComponentFixture, TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { PlanSummaryCardComponent } from './plan-summary-card.component'

describe('PlanSummaryCardComponent', () => {
  let fixture: ComponentFixture<PlanSummaryCardComponent>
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
        PlanSummaryCardComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(PlanSummaryCardComponent)
  })

  it('shows its own skeleton while loading', async () => {
    await render({ plan: null, status: 'loading' })
    expect(el().querySelector('p-skeleton')).not.toBeNull()
    expect(el().querySelector('.tile__value')).toBeNull()
    expect(el().querySelector('[role="alert"]')).toBeNull()
  })

  it('shows paid and free counts with the as-of time in Cairo', async () => {
    await render({
      plan: {
        paidRestaurantUsers: 120,
        freeRestaurantUsers: 340,
        asOf: '2026-11-29T10:05:00+02:00'
      },
      status: 'ready'
    })
    const values = Array.from(el().querySelectorAll('.tile__value')).map((n) =>
      n.textContent?.trim()
    )
    expect(values).toEqual(['120', '340'])
    expect(el().querySelector('.plan__as-of')?.textContent?.trim()).toBe(
      'As of 29/11/2026 10:05'
    )
  })

  it('shows an error with Retry that emits retry', async () => {
    const retry = jest.fn()
    fixture.componentInstance.retry.subscribe(retry)
    await render({ plan: null, status: 'error', errorCode: 'Server' })
    expect(el().querySelector('[role="alert"]')).not.toBeNull()
    el().querySelector<HTMLButtonElement>('button')!.click()
    expect(retry).toHaveBeenCalledTimes(1)
  })
})
