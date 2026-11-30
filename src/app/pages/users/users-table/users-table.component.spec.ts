import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import type { UserRow } from '../users-api.types'
import { UsersTableComponent } from './users-table.component'

const row = (over: Partial<UserRow> = {}): UserRow => ({
  id: 'u1',
  name: 'Mona Ali',
  email: 'mona@example.com',
  roles: ['RestaurantOwner'],
  restaurantId: 'r1',
  restaurantNameAr: 'النيل',
  restaurantNameEn: 'Nile',
  signUpDate: '2026-03-04T10:00:00+02:00',
  isBlocked: false,
  ...over
})

describe('UsersTableComponent', () => {
  let fixture: ComponentFixture<UsersTableComponent>
  const el = (): HTMLElement => fixture.nativeElement
  const cells = (tr = 0): HTMLElement[] =>
    Array.from(
      el().querySelectorAll('tbody tr')[tr].querySelectorAll<HTMLElement>('td')
    )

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
        UsersTableComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [provideNoopAnimations()]
    }).compileComponents()
    fixture = TestBed.createComponent(UsersTableComponent)
  })

  it('renders the five columns, a localized restaurant and a formatted date', async () => {
    await render({ rows: [row()], totalCount: 1, status: 'ready' })
    const headers = Array.from(el().querySelectorAll('th')).map((n) =>
      n.textContent?.trim()
    )
    expect(headers).toEqual([
      'Name',
      'Email',
      'Restaurant',
      'Sign-up date',
      'Status'
    ])
    const c = cells()
    expect(c[0].textContent?.trim()).toBe('Mona Ali')
    expect(c[1].textContent?.trim()).toBe('mona@example.com')
    expect(c[2].textContent?.trim()).toBe('Nile')
    expect(c[3].textContent?.trim()).toBe('04/03/2026')
    expect(c[4].textContent?.trim()).toBe('Active')
  })

  it('uses the Arabic restaurant name in Arabic', async () => {
    TestBed.inject(TranslocoService).setActiveLang('ar')
    await render({ rows: [row()], totalCount: 1 })
    expect(cells()[2].textContent?.trim()).toBe('النيل')
  })

  it('links the owner name to the owner details route and counts restaurants', async () => {
    await render({
      rows: [row({ restaurantCount: 3 })],
      totalCount: 1,
      status: 'ready'
    })
    const link = cells()[0].querySelector('a')
    expect(link?.getAttribute('href')).toBe('/users/owners/u1')
    expect(cells()[2].textContent).toContain('+2 more')
  })

  it('shows "not available" for null name, email and sign-up date', async () => {
    await render({
      rows: [row({ name: null, email: null, signUpDate: null })],
      totalCount: 1
    })
    const c = cells()
    expect(c[0].textContent?.trim()).toBe('Unnamed owner')
    for (const i of [1, 3]) {
      expect(c[i].textContent?.trim()).toBe('Not available')
    }
  })

  it('shows "not applicable" for a platform user without a restaurant', async () => {
    await render({
      rows: [
        row({
          roles: ['SystemAdmin'],
          restaurantId: null,
          restaurantNameAr: null,
          restaurantNameEn: null
        })
      ],
      totalCount: 1
    })
    expect(cells()[2].textContent?.trim()).toBe('Not applicable')
  })

  it('labels a blocked user with text, not only colour', async () => {
    await render({ rows: [row({ isBlocked: true })], totalCount: 1 })
    expect(cells()[4].textContent?.trim()).toBe('Blocked')
  })

  it('has no sort control', async () => {
    await render({ rows: [row()], totalCount: 1 })
    expect(el().querySelector('p-sorticon, p-tablesorticon')).toBeNull()
    expect(el().querySelector('[aria-sort]')).toBeNull()
    expect(el().querySelector('.p-datatable-sortable-column')).toBeNull()
  })

  it('shows the skeleton on first load and the empty state for no rows', async () => {
    await render({ rows: null, status: 'loading' })
    expect(el().querySelector('p-skeleton')).not.toBeNull()
    await render({ rows: [], status: 'ready', totalCount: 0 })
    expect(el().textContent).toContain('No matching users')
  })

  it('keeps previous rows (dimmed) while loading', async () => {
    await render({ rows: [row()], totalCount: 1, status: 'loading' })
    expect(el().querySelectorAll('tbody tr')).toHaveLength(1)
    expect(el().querySelector('.ls__content--reloading')).not.toBeNull()
  })

  it('uses the table caption as an accessible name', async () => {
    await render({ rows: [row()], totalCount: 1, status: 'ready' })
    expect(
      el().querySelector('.p-datatable-header, caption')?.textContent
    ).toContain('Users')
  })

  it('shows an error with Retry and emits retry', async () => {
    const retry = jest.fn()
    fixture.componentInstance.retry.subscribe(retry)
    await render({ rows: null, status: 'error', errorCode: 'Server' })
    el().querySelector<HTMLButtonElement>('button')!.click()
    expect(retry).toHaveBeenCalledTimes(1)
  })

  it('wraps the table in a horizontal scroll box with a paginator', async () => {
    await render({ rows: [row()], totalCount: 100 })
    expect(el().querySelector('.ut__scroll p-table')).not.toBeNull()
    expect(el().querySelector('app-paginator')).not.toBeNull()
    expect(fixture.componentInstance.pageSize()).toBe(20)
    expect(fixture.componentInstance.pageNumber()).toBe(1)
  })
})
