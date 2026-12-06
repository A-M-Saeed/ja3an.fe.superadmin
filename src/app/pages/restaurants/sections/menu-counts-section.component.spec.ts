import { ComponentFixture } from '@angular/core/testing'
import { render, setupComponent, text } from '../restaurants-testing'
import { MenuCountsSectionComponent } from './menu-counts-section.component'

describe('MenuCountsSectionComponent', () => {
  let fixture: ComponentFixture<MenuCountsSectionComponent>
  const el = (): HTMLElement => fixture.nativeElement

  beforeEach(async () => {
    fixture = await setupComponent(MenuCountsSectionComponent)
  })

  it('shows items, categories and the read-only reason', async () => {
    await render(fixture, {
      counts: { items: 120, categories: 8 },
      readOnlyReason: 'Menu counts are read-only.'
    })
    const t = text(el())
    expect(t).toContain('Menu counts')
    expect(t).toContain('Items 120')
    expect(t).toContain('Categories 8')
    expect(t).toContain('Menu counts are read-only.')
  })

  it('shows zero counts as zero', async () => {
    await render(fixture, { counts: { items: 0, categories: 0 } })
    expect(text(el())).toContain('Items 0')
  })

  it('shows its own empty state without counts', async () => {
    await render(fixture, { counts: null })
    expect(text(el())).toContain('There is no menu data.')
  })
})
