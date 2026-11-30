import { ComponentFixture, TestBed } from '@angular/core/testing'
import { Router, provideRouter } from '@angular/router'
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import type { RestaurantListItem } from '../restaurants-api.types'
import { RestaurantsTableComponent } from './restaurants-table.component'

const item = (
  id: string,
  over: Partial<RestaurantListItem> = {}
): RestaurantListItem => ({
  id,
  nameEn: `Rest ${id}`,
  nameAr: `مطعم ${id}`,
  logoUrl: null,
  planNameEn: 'Ja3an',
  planNameAr: 'جعان',
  isPaid: true,
  isActive: true,
  branchCount: 2,
  ...over
})

describe('RestaurantsTableComponent', () => {
  let fixture: ComponentFixture<RestaurantsTableComponent>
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
        RestaurantsTableComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [provideRouter([])]
    }).compileComponents()
    fixture = TestBed.createComponent(RestaurantsTableComponent)
  })

  it('renders logo placeholder, name, plan, status and branch count', async () => {
    await render({
      items: [
        item('a'),
        item('b', {
          isActive: false,
          isPaid: false,
          planNameEn: null,
          planNameAr: null
        })
      ]
    })
    const rows = el().querySelectorAll('tbody tr')
    expect(rows).toHaveLength(2)
    const first = rows[0].textContent ?? ''
    expect(first).toContain('Rest a')
    expect(first).toContain('Ja3an (Paid)')
    expect(first).toContain('Active')
    expect(first).toContain('2 branches')
    const second = rows[1].textContent ?? ''
    expect(second).toContain('No plan (Free)')
    expect(second).toContain('Inactive')
    expect(rows[0].querySelector('.rtb__placeholder')?.textContent).toBe('R')
  })

  it('shows the Arabic name when the language is Arabic', async () => {
    await render({ items: [item('a')] })
    TestBed.inject(TranslocoService).setActiveLang('ar')
    await render({})
    expect(el().querySelector('.rtb__name')?.textContent).toContain('مطعم a')
  })

  it('makes only name, status and branches sortable, not plan', async () => {
    await render({ items: [item('a')], sortBy: 'name', sortDir: 'desc' })
    const heads = Array.from(el().querySelectorAll('th'))
    expect(heads.map((h) => h.querySelector('button') !== null)).toEqual([
      false,
      true,
      false,
      true,
      true
    ])
    expect(heads[1].getAttribute('aria-sort')).toBe('descending')
    expect(heads[3].getAttribute('aria-sort')).toBe('none')
    expect(heads[2].hasAttribute('aria-sort')).toBe(false)
  })

  it('emits the column on a header click', async () => {
    await render({ items: [item('a')] })
    const emitted: string[] = []
    fixture.componentInstance.sortChange.subscribe((c) => emitted.push(c))
    el().querySelectorAll<HTMLButtonElement>('th button')[1].click()
    expect(emitted).toEqual(['isActive'])
  })

  it('opens the details on a row click and on Enter', async () => {
    await render({ items: [item('a')] })
    const nav = jest
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true)
    const row = el().querySelector<HTMLElement>('tbody tr')!
    row.click()
    expect(nav).toHaveBeenLastCalledWith(['/restaurants', 'a'])
    nav.mockClear()
    row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    expect(nav).toHaveBeenCalledWith(['/restaurants', 'a'])
  })

  it('links the name to the details page', async () => {
    await render({ items: [item('a')] })
    expect(el().querySelector('a.rtb__link')?.getAttribute('href')).toBe(
      '/restaurants/a'
    )
  })

  it('falls back to the placeholder and reports a failed logo once', async () => {
    await render({ items: [item('a', { logoUrl: 'https://x/l.png' })] })
    const failed: string[] = []
    fixture.componentInstance.logoError.subscribe((id) => failed.push(id))
    el().querySelector('img')!.dispatchEvent(new Event('error'))
    await render({})
    expect(failed).toEqual(['a'])
    expect(el().querySelector('img')).toBeNull()
    expect(el().querySelector('.rtb__placeholder')).not.toBeNull()
  })
})
