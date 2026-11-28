import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { AuthService } from '@core/auth/auth.service'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { ProfileMenuComponent, initialsOf } from './profile-menu.component'

describe('initialsOf', () => {
  it('takes the first letters of the first two words', () => {
    expect(initialsOf('Ada Lovelace Byron')).toBe('AL')
    expect(initialsOf('  ada ')).toBe('A')
    expect(initialsOf('أحمد محمد')).toBe('أم')
    expect(initialsOf('')).toBe('')
  })
})

describe('ProfileMenuComponent', () => {
  let fixture: ComponentFixture<ProfileMenuComponent>
  let logout: jest.Mock

  async function create(imageUrl: string | null = null): Promise<void> {
    logout = jest.fn()
    const user = signal({
      name: 'Ada Lovelace',
      email: 'ada@example.test',
      imageUrl
    })
    await TestBed.configureTestingModule({
      imports: [
        ProfileMenuComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        provideNoopAnimations(),
        {
          provide: AuthService,
          useValue: { user, displayName: signal('Ada Lovelace'), logout }
        }
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(ProfileMenuComponent)
    await fixture.whenStable()
  }

  const trigger = (): HTMLButtonElement =>
    fixture.nativeElement.querySelector('button.sa-profile-btn')

  afterEach(() => {
    document.body.querySelectorAll('.p-menu').forEach((n) => n.remove())
  })

  it('shows the initials avatar when there is no image', async () => {
    await create()
    // The accessible name starts with the visible text.
    expect(trigger().getAttribute('aria-label')).toBe('AL Profile menu')
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
    expect(trigger().textContent?.trim()).toBe('AL')
    expect(trigger().querySelector('img')).toBeNull()
  })

  it('shows the image when the user has one', async () => {
    await create('https://img.example/a.png')
    expect(trigger().querySelector('img')).not.toBeNull()
  })

  it('opens with the name and email and logs out without confirmation', async () => {
    await create()
    trigger().click()
    await fixture.whenStable()
    fixture.detectChanges()

    expect(trigger().getAttribute('aria-expanded')).toBe('true')
    const card = document.body.querySelector('.sa-profile-card')
    expect(card?.textContent).toContain('Ada Lovelace')
    expect(card?.textContent).toContain('ada@example.test')

    const item = Array.from(
      document.body.querySelectorAll<HTMLElement>('.p-menu-item-link')
    ).find((el) => el.textContent?.includes('Log out'))
    expect(item).toBeDefined()
    item?.click()
    await fixture.whenStable()
    expect(logout).toHaveBeenCalledTimes(1)
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  })
})
