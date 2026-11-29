import { ComponentFixture } from '@angular/core/testing'
import type { RestaurantListItem } from '../restaurants-api.types'
import { render, setupComponent, text } from '../restaurants-testing'
import { RestaurantCardComponent } from './restaurant-card.component'

const item: RestaurantListItem = {
  id: 'r1',
  nameAr: 'مطعم',
  nameEn: 'Diner',
  logoUrl: 'https://cdn.example.com/logo.png?v=1',
  planNameAr: 'جعان',
  planNameEn: 'Ja3an',
  isPaid: true,
  isActive: true,
  branchCount: 3
}

describe('RestaurantCardComponent', () => {
  let fixture: ComponentFixture<RestaurantCardComponent>
  const el = (): HTMLElement => fixture.nativeElement

  beforeEach(async () => {
    fixture = await setupComponent(RestaurantCardComponent)
  })

  it('links to the details page and shows name, plan text and branches', async () => {
    await render(fixture, { restaurant: item })
    expect(el().querySelector('a')?.getAttribute('href')).toBe(
      '/restaurants/r1'
    )
    const t = text(el())
    expect(t).toContain('Diner')
    expect(t).toContain('Ja3an (Paid)')
    expect(t).toContain('Active')
    expect(t).toContain('3 branches')
  })

  it('uses the logo URL untouched', async () => {
    await render(fixture, { restaurant: item })
    expect(el().querySelector('img')?.getAttribute('src')).toBe(item.logoUrl)
  })

  it('shows a placeholder when there is no logo', async () => {
    await render(fixture, { restaurant: { ...item, logoUrl: null } })
    expect(el().querySelector('img')).toBeNull()
    expect(el().querySelector('.item__placeholder')).not.toBeNull()
  })

  it('falls back to the placeholder and emits logoError on image error', async () => {
    const errors: string[] = []
    fixture.componentInstance.logoError.subscribe((id) => errors.push(id))
    await render(fixture, { restaurant: item })
    el().querySelector('img')!.dispatchEvent(new Event('error'))
    fixture.detectChanges()
    expect(errors).toEqual(['r1'])
    expect(el().querySelector('img')).toBeNull()
    expect(el().querySelector('.item__placeholder')).not.toBeNull()
  })

  it('shows no plan name and a Free label without a plan', async () => {
    await render(fixture, {
      restaurant: { ...item, planNameAr: null, planNameEn: null, isPaid: false }
    })
    expect(text(el())).toContain('No plan (Free)')
  })

  it('falls back to the other language, then to the unnamed text', async () => {
    await render(fixture, { restaurant: { ...item, nameEn: null } })
    expect(text(el())).toContain('مطعم')
    await render(fixture, { restaurant: { ...item, nameAr: null, nameEn: '' } })
    expect(text(el())).toContain('Unnamed restaurant')
  })

  it('shows an inactive restaurant as text', async () => {
    await render(fixture, { restaurant: { ...item, isActive: false } })
    expect(text(el())).toContain('Inactive')
  })

  it('uses the singular and dual branch forms', async () => {
    await render(fixture, { restaurant: { ...item, branchCount: 1 } })
    expect(text(el())).toContain('1 branch')
    expect(text(el())).not.toContain('1 branches')
    await render(fixture, { restaurant: { ...item, branchCount: 2 } })
    expect(text(el())).toContain('2 branches')
  })
})
