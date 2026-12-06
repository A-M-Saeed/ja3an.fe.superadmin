import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { ChangeDetectionStrategy, Component, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { of } from 'rxjs'
import { AuthService } from '@core/auth/auth.service'
import { NOTIFICATIONS_API } from '@core/notifications/notifications-api'
import { LanguageService } from '@core/transloco/language.service'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { HeaderComponent } from './header.component'

const toolsLoader = jest.fn()
jest.mock('@core/mocks/mock-registry', () => ({
  loadMockAdminSwitch: () => toolsLoader()
}))

@Component({
  selector: 'app-fake-tool',
  template: 'tool',
  changeDetection: ChangeDetectionStrategy.OnPush
})
class FakeToolComponent {}

describe('HeaderComponent', () => {
  let fixture: ComponentFixture<HeaderComponent>
  let toggle: jest.Mock

  async function create(): Promise<void> {
    toggle = jest.fn()
    await TestBed.configureTestingModule({
      imports: [
        HeaderComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        provideNoopAnimations(),
        {
          provide: LanguageService,
          useValue: { lang: signal('en'), dir: signal('ltr'), toggle }
        },
        {
          provide: AuthService,
          useValue: {
            user: signal({ name: 'Ada', email: 'a@x.test', imageUrl: null }),
            displayName: signal('Ada'),
            userId: signal('u1'),
            logout: jest.fn()
          }
        },
        {
          provide: NOTIFICATIONS_API,
          useValue: {
            getMy: jest.fn(),
            getMyLatest: () => of([]),
            getMyUnreadCount: () => of(0),
            markAsRead: () => of(undefined),
            markAllAsRead: () => of({ updated: 0 })
          }
        }
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(HeaderComponent)
    await fixture.whenStable()
  }

  const el = (): HTMLElement => fixture.nativeElement

  beforeEach(() => {
    toolsLoader.mockReset()
    toolsLoader.mockResolvedValue(null)
  })

  it('emits menuToggle from the hamburger', async () => {
    await create()
    const emitted = jest.fn()
    fixture.componentInstance.menuToggle.subscribe(emitted)
    const burger = el().querySelector('.sa-header__menu') as HTMLButtonElement
    expect(burger.getAttribute('aria-label')).toBe('Open menu')
    burger.click()
    expect(emitted).toHaveBeenCalledTimes(1)
  })

  it('reflects the overlay state on the hamburger', async () => {
    await create()
    fixture.componentRef.setInput('menuOpen', true)
    await fixture.whenStable()
    expect(
      el().querySelector('.sa-header__menu')?.getAttribute('aria-expanded')
    ).toBe('true')
  })

  it('toggles the language through LanguageService', async () => {
    await create()
    const button = el().querySelector('.sa-header__lang') as HTMLButtonElement
    // English is active, so the button offers Arabic.
    expect(button.textContent).toContain('العربية')
    button.click()
    expect(toggle).toHaveBeenCalledTimes(1)
  })

  it('switches language in place: the toggle never navigates or reloads', async () => {
    await create()
    const button = el().querySelector('.sa-header__lang') as HTMLButtonElement
    expect(button.type).toBe('button')
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    button.dispatchEvent(click)
    expect(toggle).toHaveBeenCalledTimes(1)
    // No default action (form submit / link) that could reload the page.
    expect(click.defaultPrevented).toBe(false)
    expect(button.closest('form')).toBeNull()
    expect(button.closest('a')).toBeNull()
  })

  it('hosts the bell and the profile menu', async () => {
    await create()
    expect(el().querySelector('app-notification-bell')).not.toBeNull()
    expect(el().querySelector('app-profile-menu')).not.toBeNull()
  })

  it('renders nothing in the mock slot when the registry resolves null', async () => {
    await create()
    expect(el().querySelector('.sa-header__dev-tools')).toBeNull()
  })

  it('renders the component the registry resolves in the mock slot', async () => {
    toolsLoader.mockResolvedValue(FakeToolComponent)
    await create()
    await fixture.whenStable()
    expect(
      el().querySelector('.sa-header__dev-tools app-fake-tool')
    ).not.toBeNull()
  })
})
