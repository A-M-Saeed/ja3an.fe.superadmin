import { ComponentFixture, TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import type { UsersSummary } from '../users-api.types'
import { UsersFiguresComponent } from './users-figures.component'

const SUMMARY: UsersSummary = {
  from: '2026-11-01',
  to: '2026-11-29',
  counts: {
    customerAccounts: 1200,
    restaurantOwners: 40,
    restaurantStaff: 150,
    platformUsers: 6
  },
  newSignUps: 17
}

describe('UsersFiguresComponent', () => {
  let fixture: ComponentFixture<UsersFiguresComponent>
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
        UsersFiguresComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(UsersFiguresComponent)
  })

  it('shows the five figures with the customer accounts label and note', async () => {
    await render({ summary: SUMMARY, status: 'ready' })
    const labels = Array.from(el().querySelectorAll('.tile__label')).map((n) =>
      n.textContent?.trim()
    )
    expect(labels).toEqual([
      'Customer accounts',
      'Restaurant owners',
      'Restaurant staff',
      'Platform users',
      'New sign-ups'
    ])
    const values = Array.from(el().querySelectorAll('.tile__value')).map((n) =>
      n.textContent?.trim()
    )
    expect(values).toEqual(['1,200', '40', '150', '6', '17'])
    expect(el().querySelector('.tile__hint')?.textContent).toContain(
      'per restaurant'
    )
  })

  it('has no usage-time or last-login tile', async () => {
    await render({ summary: SUMMARY })
    expect(el().textContent?.toLowerCase()).not.toMatch(/last login|usage/)
  })

  it('shows skeleton tiles while loading', async () => {
    await render({ summary: null, status: 'loading' })
    expect(el().querySelectorAll('app-stat-tile')).toHaveLength(5)
    expect(el().querySelectorAll('p-skeleton')).toHaveLength(5)
  })

  it('shows one error with Retry and emits retry', async () => {
    const retry = jest.fn()
    fixture.componentInstance.retry.subscribe(retry)
    await render({ summary: null, status: 'error', errorCode: 'Network' })
    expect(el().querySelector('[role="alert"]')).not.toBeNull()
    expect(el().querySelectorAll('app-stat-tile')).toHaveLength(0)
    el().querySelector<HTMLButtonElement>('button')!.click()
    expect(retry).toHaveBeenCalledTimes(1)
  })
})
