import { ChangeDetectionStrategy, Component } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { Router, provideRouter } from '@angular/router'
import { signal } from '@angular/core'
import { TranslocoTestingModule } from '@jsverse/transloco'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { LanguageService } from '@core/transloco/language.service'
import { SidebarComponent } from './sidebar.component'

@Component({
  selector: 'app-dummy',
  template: '',
  changeDetection: ChangeDetectionStrategy.OnPush
})
class DummyComponent {}

function mockMatchMedia(matches: boolean): void {
  const query = {
    matches,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn()
  }
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: jest.fn(() => query)
  })
}

describe('SidebarComponent', () => {
  let fixture: ComponentFixture<SidebarComponent>
  let router: Router
  let dir = signal('ltr')

  async function create(mobile = false, direction = 'ltr'): Promise<void> {
    dir = signal(direction)
    mockMatchMedia(mobile)
    await TestBed.configureTestingModule({
      imports: [
        SidebarComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        { provide: LanguageService, useValue: { dir } },
        provideRouter(
          [
            'revenue',
            'data-quality',
            'restaurants-revenue',
            'users',
            'platform-staff',
            'restaurants',
            'support-requests'
          ].map((path) => ({ path, component: DummyComponent }))
        )
      ]
    }).compileComponents()
    router = TestBed.inject(Router)
    fixture = TestBed.createComponent(SidebarComponent)
    await fixture.whenStable()
  }

  const root = (): HTMLElement => fixture.nativeElement
  const links = (): HTMLAnchorElement[] =>
    Array.from(root().querySelectorAll('a.sa-nav__link'))
  const aside = (): HTMLElement => root().querySelector('aside') as HTMLElement

  afterEach(() => {
    delete (window as { matchMedia?: unknown }).matchMedia
  })

  it('lists the seven pages in order', async () => {
    await create()
    expect(links().map((a) => a.textContent?.trim())).toEqual([
      'Revenue',
      'Data quality',
      'Restaurants revenue',
      'Restaurant owners',
      'Platform staff',
      'Restaurants',
      'Support requests'
    ])
    expect(links().map((a) => a.getAttribute('href'))).toEqual([
      '/revenue',
      '/data-quality',
      '/restaurants-revenue',
      '/users',
      '/platform-staff',
      '/restaurants',
      '/support-requests'
    ])
  })

  it('highlights the page of the current url', async () => {
    await create()
    await router.navigateByUrl('/users')
    await fixture.whenStable()
    const active = links().filter((a) => a.classList.contains('is-active'))
    expect(active).toHaveLength(1)
    expect(active[0].textContent?.trim()).toBe('Restaurant owners')
    expect(active[0].getAttribute('aria-current')).toBe('page')

    await router.navigateByUrl('/restaurants-revenue')
    await fixture.whenStable()
    const next = links().filter((a) => a.classList.contains('is-active'))
    expect(next.map((a) => a.textContent?.trim())).toEqual([
      'Restaurants revenue'
    ])
  })

  it('collapses to icons on desktop and expands again', async () => {
    await create()
    const toggle = root().querySelector(
      '.sa-sidebar__collapse'
    ) as HTMLButtonElement
    expect(aside().classList.contains('is-collapsed')).toBe(false)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')

    toggle.click()
    await fixture.whenStable()
    expect(aside().classList.contains('is-collapsed')).toBe(true)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(toggle.getAttribute('aria-label')).toBe('Expand sidebar')
    // Labels stay in the DOM (visually hidden) so links keep their names.
    expect(links()[0].textContent?.trim()).toBe('Revenue')

    toggle.click()
    await fixture.whenStable()
    expect(aside().classList.contains('is-collapsed')).toBe(false)
  })

  it('is an overlay on mobile: closed by default, no collapse button', async () => {
    await create(true)
    expect(root().classList.contains('is-mobile')).toBe(true)
    expect(root().querySelector('.sa-backdrop')).toBeNull()
    expect(root().querySelector('.sa-sidebar__collapse')).toBeNull()
    expect(aside().classList.contains('is-open')).toBe(false)
  })

  it('opens with a backdrop and closes on backdrop click', async () => {
    await create(true)
    fixture.componentRef.setInput('mobileOpen', true)
    await fixture.whenStable()
    expect(aside().classList.contains('is-open')).toBe(true)
    const backdrop = root().querySelector('.sa-backdrop') as HTMLElement
    expect(backdrop).not.toBeNull()

    backdrop.click()
    await fixture.whenStable()
    expect(fixture.componentInstance.mobileOpen()).toBe(false)
    expect(root().querySelector('.sa-backdrop')).toBeNull()
  })

  it('closes the overlay after choosing a page', async () => {
    await create(true)
    fixture.componentRef.setInput('mobileOpen', true)
    await fixture.whenStable()

    links()[3].click()
    await fixture.whenStable()
    expect(router.url).toBe('/users')
    expect(fixture.componentInstance.mobileOpen()).toBe(false)
    expect(root().querySelector('.sa-backdrop')).toBeNull()
  })

  it('closes the overlay on Escape', async () => {
    await create(true)
    fixture.componentRef.setInput('mobileOpen', true)
    await fixture.whenStable()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await fixture.whenStable()
    expect(fixture.componentInstance.mobileOpen()).toBe(false)
  })

  it('mirrors the collapse chevron by state and direction', async () => {
    const icon = (): string =>
      root().querySelector('.sa-sidebar__collapse i')?.className ?? ''
    for (const [direction, expanded, collapsed] of [
      ['ltr', 'pi-angle-double-left', 'pi-angle-double-right'],
      ['rtl', 'pi-angle-double-right', 'pi-angle-double-left']
    ]) {
      TestBed.resetTestingModule()
      await create(false, direction)
      expect(icon()).toContain(expanded)
      ;(
        root().querySelector('.sa-sidebar__collapse') as HTMLButtonElement
      ).click()
      await fixture.whenStable()
      expect(icon()).toContain(collapsed)
    }
  })

  describe('mobile overlay', () => {
    async function open(): Promise<void> {
      const hamburger = document.createElement('button')
      hamburger.className = 'sa-header__menu'
      document.body.appendChild(hamburger)
      hamburger.focus()
      fixture.componentRef.setInput('mobileOpen', true)
      await fixture.whenStable()
      await fixture.whenStable()
    }

    afterEach(() => {
      document
        .querySelectorAll('.sa-header__menu, .p-popover')
        .forEach((n) => n.remove())
    })

    it('is a modal dialog only while open, focusing the close button', async () => {
      await create(true)
      expect(aside().getAttribute('role')).toBeNull()
      await open()
      expect(aside().getAttribute('role')).toBe('dialog')
      expect(aside().getAttribute('aria-modal')).toBe('true')
      expect(document.activeElement).toBe(
        root().querySelector('.sa-sidebar__close')
      )
    })

    it('restores focus to the opener on close', async () => {
      await create(true)
      await open()
      const hamburger = document.querySelector('.sa-header__menu')
      ;(root().querySelector('.sa-sidebar__close') as HTMLElement).click()
      await fixture.whenStable()
      await fixture.whenStable()
      expect(aside().getAttribute('role')).toBeNull()
      expect(document.activeElement).toBe(hamburger)
    })

    it('does not close on Escape while a popover is the top layer', async () => {
      await create(true)
      await open()
      const popover = document.createElement('div')
      popover.className = 'p-popover'
      document.body.appendChild(popover)
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      await fixture.whenStable()
      expect(fixture.componentInstance.mobileOpen()).toBe(true)

      popover.remove()
      const prevented = new KeyboardEvent('keydown', {
        key: 'Escape',
        cancelable: true
      })
      prevented.preventDefault()
      document.dispatchEvent(prevented)
      expect(fixture.componentInstance.mobileOpen()).toBe(true)
    })
  })
})
