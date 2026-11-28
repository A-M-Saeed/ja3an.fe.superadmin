import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { ActivatedRoute, Router } from '@angular/router'
import { environment } from '@environment/environment'
import { Observable, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { AuthService } from '@core/auth/auth.service'
import { staffOnlyError } from '@core/auth/login-error'
import { RecaptchaComponent } from '@core/auth/recaptcha/recaptcha.component'
import { loadRecaptcha } from '@core/auth/recaptcha/recaptcha-loader'
import { LoginComponent } from './login.component'

jest.mock('@core/auth/recaptcha/recaptcha-loader', () => ({
  loadRecaptcha: jest.fn()
}))

interface Internals {
  userName: { set(v: string): void }
  password: { set(v: string): void }
}

describe('LoginComponent', () => {
  const original = environment.useMocks
  const grecaptcha = { render: jest.fn(), reset: jest.fn() }
  const auth = {
    login: jest.fn<Observable<unknown>, unknown[]>(),
    notice: signal<'staffOnly' | null>(null),
    clearNotice: jest.fn()
  }
  const router = { navigateByUrl: jest.fn() }
  let returnUrl: string | null = null

  const create = (useMocks: boolean): ComponentFixture<LoginComponent> => {
    environment.useMocks = useMocks
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideNoopAnimations(),
        { provide: AuthService, useValue: auth },
        { provide: Router, useValue: router },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: { get: () => returnUrl } }
          }
        }
      ]
    })
    const fixture = TestBed.createComponent(LoginComponent)
    fixture.detectChanges()
    return fixture
  }

  const text = (f: ComponentFixture<LoginComponent>): string =>
    (f.nativeElement as HTMLElement).textContent ?? ''
  const submitButton = (f: ComponentFixture<LoginComponent>) =>
    f.debugElement.query(By.css('button[type="submit"]'))
      .nativeElement as HTMLButtonElement
  const fill = (f: ComponentFixture<LoginComponent>) => {
    const c = f.componentInstance as unknown as Internals
    c.userName.set('admin@example.test')
    c.password.set('secret')
    f.detectChanges()
  }
  const submit = (f: ComponentFixture<LoginComponent>) => {
    f.debugElement
      .query(By.css('form'))
      .triggerEventHandler('ngSubmit', undefined)
    f.detectChanges()
  }
  const recaptcha = (f: ComponentFixture<LoginComponent>) =>
    f.debugElement.query(By.directive(RecaptchaComponent))
      .componentInstance as RecaptchaComponent

  beforeEach(() => {
    jest.clearAllMocks()
    returnUrl = null
    auth.notice.set(null)
    auth.login.mockReturnValue(of({}))
    grecaptcha.render.mockReturnValue(1)
    ;(loadRecaptcha as jest.Mock).mockResolvedValue(grecaptcha)
  })

  afterEach(() => {
    environment.useMocks = original
  })

  describe('real mode', () => {
    it('disables submit until a reCAPTCHA token exists', () => {
      const f = create(false)
      fill(f)
      expect(submitButton(f).disabled).toBe(true)
      recaptcha(f).tokenChange.emit('tok')
      f.detectChanges()
      expect(submitButton(f).disabled).toBe(false)
      recaptcha(f).tokenChange.emit(null)
      f.detectChanges()
      expect(submitButton(f).disabled).toBe(true)
    })

    it('sends the credentials and the token', () => {
      const f = create(false)
      fill(f)
      recaptcha(f).tokenChange.emit('tok')
      submit(f)
      expect(auth.login).toHaveBeenCalledWith({
        userName: 'admin@example.test',
        password: 'secret',
        rememberMe: false,
        recaptchaToken: 'tok'
      })
    })

    it('shows AUTH.captchaFailed when the script cannot load', async () => {
      ;(loadRecaptcha as jest.Mock).mockRejectedValue(new Error('blocked'))
      const f = create(false)
      await f.whenStable()
      await Promise.resolve()
      f.detectChanges()
      expect(text(f)).toContain('AUTH.captchaFailed')
    })

    it('resets the challenge after a failed sign-in', () => {
      auth.login.mockReturnValue(
        throwError(() => new ApiError({ status: 401, code: 'LoginFailed' }))
      )
      const f = create(false)
      fill(f)
      const instance = recaptcha(f)
      const reset = jest.spyOn(instance, 'reset')
      instance.tokenChange.emit('tok')
      submit(f)
      expect(reset).toHaveBeenCalled()
    })

    it('has no mock buttons', () => {
      const f = create(false)
      expect(f.debugElement.queryAll(By.css('.mock-actions')).length).toBe(0)
      expect(text(f)).not.toContain('AUTH.mock.')
    })
  })

  describe('errors', () => {
    it.each([
      ['LoginFailed', 'AUTH.loginFailed'],
      ['AccountDisabled', 'AUTH.accountDisabled'],
      ['EmailNotVerified', 'AUTH.emailNotVerified'],
      ['UserNotActive', 'AUTH.userNotActive'],
      ['DashboardNotAllowed', 'AUTH.dashboardNotAllowed'],
      ['Network', 'AUTH.networkError'],
      ['Weird', 'AUTH.unknownError']
    ])('shows the message of %s', (code, key) => {
      auth.login.mockReturnValue(
        throwError(() => new ApiError({ status: 401, code }))
      )
      const f = create(true)
      fill(f)
      submit(f)
      expect(text(f)).toContain(key)
      expect(router.navigateByUrl).not.toHaveBeenCalled()
    })

    it('shows the staff-only message when the account is refused', () => {
      auth.login.mockReturnValue(throwError(() => staffOnlyError()))
      const f = create(true)
      fill(f)
      submit(f)
      expect(text(f)).toContain('AUTH.staffOnly')
    })

    it('shows the staff-only notice of a forced sign-out once', () => {
      auth.notice.set('staffOnly')
      const f = create(true)
      expect(text(f)).toContain('AUTH.staffOnly')
      expect(auth.clearNotice).toHaveBeenCalled()
    })
  })

  describe('mock mode', () => {
    it('enables submit without a token and shows the three mock buttons', () => {
      const f = create(true)
      fill(f)
      expect(submitButton(f).disabled).toBe(false)
      expect(f.debugElement.query(By.directive(RecaptchaComponent))).toBeNull()
      const labels = text(f)
      expect(labels).toContain('AUTH.mock.systemOwner')
      expect(labels).toContain('AUTH.mock.customer')
      expect(labels).toContain('AUTH.mock.restaurantOwner')
    })

    it.each([
      [0, 'admin-a'],
      [1, 'customer'],
      [2, 'restaurant-owner']
    ])('mock button %s signs in as %s', (index, userName) => {
      const f = create(true)
      const buttons = f.debugElement.queryAll(By.css('.mock-actions button'))
      expect(buttons).toHaveLength(3)
      ;(buttons[index].nativeElement as HTMLButtonElement).click()
      expect(auth.login).toHaveBeenCalledWith(
        expect.objectContaining({ userName })
      )
    })
  })

  describe('navigation after sign-in', () => {
    it.each([
      [null, '/revenue'],
      ['/users', '/users'],
      ['/restaurants/12?tab=1', '/restaurants/12?tab=1'],
      ['https://evil.test/x', '/revenue'],
      ['//evil.test/x', '/revenue'],
      ['javascript:alert(1)', '/revenue'],
      ['/\\evil.test', '/revenue'],
      ['/unknown', '/revenue']
    ])('returnUrl %s lands on %s', (value, expected) => {
      returnUrl = value
      const f = create(true)
      fill(f)
      submit(f)
      expect(router.navigateByUrl).toHaveBeenCalledWith(expected)
    })
  })
})
