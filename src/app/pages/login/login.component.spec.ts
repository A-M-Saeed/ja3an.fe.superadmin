import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { ActivatedRoute, Router } from '@angular/router'
import { Observable, of, throwError } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { AuthService } from '@core/auth/auth.service'
import { staffOnlyError } from '@core/auth/login-error'
import { FixedCaptchaToken } from '@core/auth/recaptcha/fixed-captcha-token'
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
  const grecaptcha = { render: jest.fn(), reset: jest.fn() }
  const auth = {
    login: jest.fn<Observable<unknown>, unknown[]>(),
    notice: signal<'staffOnly' | null>(null),
    clearNotice: jest.fn()
  }
  const router = { navigateByUrl: jest.fn() }
  let returnUrl: string | null = null

  const create = (fixedToken?: string): ComponentFixture<LoginComponent> => {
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
    if (fixedToken) TestBed.inject(FixedCaptchaToken).token.set(fixedToken)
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

  describe('real mode', () => {
    it('disables submit until a reCAPTCHA token exists', () => {
      const f = create()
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
      const f = create()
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
      const f = create()
      await f.whenStable()
      await Promise.resolve()
      f.detectChanges()
      expect(text(f)).toContain('AUTH.captchaFailed')
    })

    it('resets the challenge after a failed sign-in', () => {
      auth.login.mockReturnValue(
        throwError(() => new ApiError({ status: 401, code: 'LoginFailed' }))
      )
      const f = create()
      fill(f)
      const instance = recaptcha(f)
      const reset = jest.spyOn(instance, 'reset')
      instance.tokenChange.emit('tok')
      submit(f)
      expect(reset).toHaveBeenCalled()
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
      const f = create('fixed-token')
      fill(f)
      submit(f)
      expect(text(f)).toContain(key)
      expect(router.navigateByUrl).not.toHaveBeenCalled()
    })

    it('shows the staff-only message when the account is refused', () => {
      auth.login.mockReturnValue(throwError(() => staffOnlyError()))
      const f = create('fixed-token')
      fill(f)
      submit(f)
      expect(text(f)).toContain('AUTH.staffOnly')
    })

    it('shows the staff-only notice of a forced sign-out once', () => {
      auth.notice.set('staffOnly')
      const f = create('fixed-token')
      expect(text(f)).toContain('AUTH.staffOnly')
      expect(auth.clearNotice).toHaveBeenCalled()
    })
  })

  describe('with a fixed captcha token (mock mode)', () => {
    it('enables submit without a challenge and sends the token', () => {
      const f = create('fixed-token')
      fill(f)
      expect(submitButton(f).disabled).toBe(false)
      submit(f)
      expect(auth.login).toHaveBeenCalledWith({
        userName: 'admin@example.test',
        password: 'secret',
        rememberMe: false,
        recaptchaToken: 'fixed-token'
      })
      expect(loadRecaptcha).not.toHaveBeenCalled()
    })
  })

  describe('page content', () => {
    it('has only the username and password fields and the submit button', () => {
      const f = create()
      const root = f.nativeElement as HTMLElement
      expect(root.querySelectorAll('input')).toHaveLength(2)
      expect(root.querySelectorAll('button[type="submit"]')).toHaveLength(1)
      expect(root.querySelectorAll('button[type="button"]')).toHaveLength(
        root.querySelectorAll('p-password button[type="button"]').length
      )
      expect(root.querySelector('.mock-actions')).toBeNull()
    })

    it('has no mock buttons, text or code in its template or component', () => {
      const dir = join(process.cwd(), 'src/app/pages/login')
      const files = ['login.component.html', 'login.component.ts']
      for (const file of files) {
        const text = readFileSync(join(dir, file), 'utf8')
        expect(text).not.toMatch(
          /mock|Sign in as|useMocks|admin-a|restaurant-owner|customer/i
        )
      }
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
      const f = create('fixed-token')
      fill(f)
      submit(f)
      expect(router.navigateByUrl).toHaveBeenCalledWith(expected)
    })
  })
})
