import { signal } from '@angular/core'
import { ComponentFixture } from '@angular/core/testing'
import { LookupsStore } from '@core/lookups/lookups.store'
import {
  hasEditingControl,
  makeBasics,
  render,
  setupComponent,
  text
} from '../restaurants-testing'
import { BasicsSectionComponent } from './basics-section.component'

const LABELS: Record<string, Record<string, string>> = {
  cuisines: { italian: 'Italian' },
  priceRanges: { $$: 'Moderate' },
  businessTypes: { Restaurant: 'Restaurant type' }
}
// Same contract as the real store: the raw code when the code is unknown.
const lookupsStatus = signal<'ready' | 'error'>('ready')
const retry = jest.fn()
const fakeLookups = {
  status: lookupsStatus,
  retry,
  label: (kind: string, code: string | null | undefined) =>
    code ? (LABELS[kind]?.[code] ?? code) : ''
}

describe('BasicsSectionComponent', () => {
  let fixture: ComponentFixture<BasicsSectionComponent>
  const el = (): HTMLElement => fixture.nativeElement

  beforeEach(async () => {
    lookupsStatus.set('ready')
    retry.mockClear()
    fixture = await setupComponent(BasicsSectionComponent, [
      { provide: LookupsStore, useValue: fakeLookups }
    ])
  })

  it('shows the heading, names, call center and ordering settings', async () => {
    await render(fixture, { basics: makeBasics() })
    const t = text(el())
    expect(el().querySelector('h2')?.textContent).toContain('Basics')
    expect(t).toContain('Diner')
    expect(t).toContain('مطعم')
    expect(t).toContain('19999')
    expect(t).toContain('Offers delivery Yes')
    expect(t).toContain('Offers pickup No')
    expect(t).toContain('Payment timing Pay first')
    expect(t).toContain('Order hold time (minutes) 45')
    expect(t).toContain('diner.example.com')
  })

  it('labels cuisine, price range and business type through the lookups', async () => {
    await render(fixture, { basics: makeBasics() })
    const t = text(el())
    expect(t).toContain('Cuisine Italian')
    expect(t).toContain('Price range Moderate')
    expect(t).toContain('Business type Restaurant type')
  })

  it('shows the raw code for an unknown lookup code', async () => {
    await render(fixture, {
      basics: makeBasics({ cuisine: 'mystery', priceRange: '$$$$' })
    })
    const t = text(el())
    expect(t).toContain('Cuisine mystery')
    expect(t).toContain('Price range $$$$')
  })

  it('shows a non-blocking note with a Retry when lookups failed', async () => {
    lookupsStatus.set('error')
    await render(fixture, { basics: makeBasics() })
    expect(text(el())).toContain('Names unavailable, showing codes')
    const btn = el().querySelector<HTMLButtonElement>('.lookups-note button')!
    btn.click()
    expect(retry).toHaveBeenCalledTimes(1)
  })

  it('hides the note when lookups are fine', async () => {
    await render(fixture, { basics: makeBasics() })
    expect(el().querySelector('.lookups-note')).toBeNull()
  })

  it('falls back to the raw payment timing when its key is absent', async () => {
    await render(fixture, {
      basics: makeBasics({
        orderingSettings: {
          offersDelivery: true,
          offersPickup: true,
          paymentTiming: 'Mystery' as never,
          payFirstHoldMinutes: 30
        }
      })
    })
    expect(text(el())).toContain('Payment timing Mystery')
  })

  it('shows Not available for missing values', async () => {
    await render(fixture, {
      basics: makeBasics({
        descriptionEn: null,
        callCenterNumber: null,
        cuisine: null
      })
    })
    expect(text(el())).toContain('Call center number Not available')
    expect(text(el())).toContain('Cuisine Not available')
  })

  it('shows the logo untouched, or a no-logo text after an image error', async () => {
    const errors = jest.fn()
    fixture.componentInstance.logoError.subscribe(errors)
    await render(fixture, { basics: makeBasics() })
    const img = el().querySelector('img')!
    expect(img.getAttribute('src')).toBe('https://cdn.example.com/logo.png?v=1')
    img.dispatchEvent(new Event('error'))
    fixture.detectChanges()
    expect(errors).toHaveBeenCalledTimes(1)
    expect(el().querySelector('img')).toBeNull()
    expect(text(el())).toContain('No logo')
  })

  it('shows a new logo URL after an upload even when the old one failed', async () => {
    await render(fixture, { basics: makeBasics() })
    el().querySelector('img')!.dispatchEvent(new Event('error'))
    fixture.detectChanges()
    expect(el().querySelector('img')).toBeNull()
    await render(fixture, {
      basics: makeBasics({ logoUrl: 'data:image/svg+xml;charset=utf-8,new' })
    })
    expect(el().querySelector('img')!.getAttribute('src')).toBe(
      'data:image/svg+xml;charset=utf-8,new'
    )
  })

  it('renders http links as is with rel=noopener and unsafe values as text', async () => {
    await render(fixture, {
      basics: makeBasics({ x: 'javascript:alert(1)' })
    })
    const links = el().querySelectorAll('a')
    expect(links).toHaveLength(1)
    expect(links[0].getAttribute('href')).toBe('http://facebook.com/diner')
    expect(links[0].getAttribute('rel')).toContain('noopener')
    const t = text(el())
    expect(t).toContain('javascript:alert(1)')
    for (const n of [
      'Facebook',
      'Instagram',
      'X',
      'YouTube',
      'Snapchat',
      'TikTok'
    ]) {
      expect(t).toContain(n)
    }
  })

  it('does not render online payment, cash on delivery or under construction', async () => {
    await render(fixture, { basics: makeBasics() })
    const t = text(el())
    expect(t).not.toContain('Online payment')
    expect(t).not.toContain('Cash on delivery')
    expect(t).not.toContain('Under construction')
  })

  it('keeps every read-only value visible in edit mode, with the slot below', async () => {
    await render(fixture, { basics: makeBasics(), mode: 'edit' })
    const t = text(el())
    for (const v of [
      'Diner',
      'A diner',
      '19999',
      'Italian',
      'Moderate',
      'Restaurant type',
      'diner.example.com',
      'Subdomain diner',
      'http://facebook.com/diner',
      'Offers delivery Yes',
      'Payment timing Pay first'
    ]) {
      expect(t).toContain(v)
    }
    expect(el().querySelector('img')).not.toBeNull()
  })

  it('has no editing control in view mode', async () => {
    await render(fixture, { basics: makeBasics(), mode: 'view' })
    expect(hasEditingControl(el())).toBe(false)
  })
})
