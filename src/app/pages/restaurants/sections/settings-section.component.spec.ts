import { ComponentFixture } from '@angular/core/testing'
import {
  hasEditingControl,
  makeSettings,
  render,
  setupComponent,
  text
} from '../restaurants-testing'
import { SettingsSectionComponent } from './settings-section.component'

describe('SettingsSectionComponent', () => {
  let fixture: ComponentFixture<SettingsSectionComponent>
  const el = (): HTMLElement => fixture.nativeElement

  beforeEach(async () => {
    fixture = await setupComponent(SettingsSectionComponent)
  })

  it('shows currency, the fixed tax rate and the tax state', async () => {
    await render(fixture, { settings: makeSettings() })
    const t = text(el())
    expect(t).toContain('Currency EGP')
    expect(t).toContain('Tax rate 14% (fixed)')
    expect(t).toContain('Tax enabled On')
    expect(t).not.toMatch(/tax included/i)
  })

  it('shows a dash with an accessible label when the currency is null', async () => {
    await render(fixture, { settings: makeSettings({ currency: null }) })
    const dash = el().querySelector('.no-currency') as HTMLElement
    expect(dash.textContent?.trim()).toBe('—')
    expect(dash.getAttribute('aria-label')).toBe('No currency set')
    expect(text(el())).not.toContain('EGP')
  })

  it('renders online payment, cash on delivery and under construction here', async () => {
    await render(fixture, { settings: makeSettings() })
    const t = text(el())
    expect(t).toContain('Online payment On')
    expect(t).toContain('Cash on delivery Off')
    expect(t).toContain('Under construction On')
  })

  it('keeps the read-only values visible in edit mode', async () => {
    await render(fixture, { settings: makeSettings(), mode: 'edit' })
    const t = text(el())
    expect(t).toContain('Currency EGP')
    expect(t).toContain('Tax rate 14% (fixed)')
    expect(t).toContain('Tax enabled On')
    expect(t).toContain('Online payment On')
    expect(t).toContain('Cash on delivery Off')
    expect(t).toContain('Under construction On')
  })

  it('has no editing control in view mode', async () => {
    await render(fixture, { settings: makeSettings(), mode: 'view' })
    expect(hasEditingControl(el())).toBe(false)
  })
})
