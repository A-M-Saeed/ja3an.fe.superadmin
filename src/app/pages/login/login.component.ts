import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild
} from '@angular/core'
import { FormsModule } from '@angular/forms'
import { ActivatedRoute, Router } from '@angular/router'
import { TranslocoDirective } from '@jsverse/transloco'
import { environment } from '@environment/environment'
import { ButtonModule } from 'primeng/button'
import { InputTextModule } from 'primeng/inputtext'
import { MessageModule } from 'primeng/message'
import { PasswordModule } from 'primeng/password'
import { AuthService } from '@core/auth/auth.service'
import type { LoginRequest } from '@core/auth/auth-api.types'
import { loginErrorKey } from '@core/auth/login-error'
import { RecaptchaComponent } from '@core/auth/recaptcha/recaptcha.component'
import { sanitizeReturnUrl } from '@core/auth/safe-return-url'

/** The mock sign-in buttons send a short key as the user name. */
const MOCK_PASSWORD = 'password'

@Component({
  selector: 'app-login',
  imports: [
    FormsModule,
    TranslocoDirective,
    ButtonModule,
    InputTextModule,
    MessageModule,
    PasswordModule,
    RecaptchaComponent
  ],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LoginComponent {
  private readonly auth = inject(AuthService)
  private readonly router = inject(Router)
  private readonly route = inject(ActivatedRoute)
  private readonly recaptcha = viewChild(RecaptchaComponent)

  protected readonly environment = environment

  protected readonly userName = signal('')
  protected readonly password = signal('')
  protected readonly submitting = signal(false)
  protected readonly errorKey = signal<string | null>(null)
  protected readonly captchaToken = signal<string | null>(null)
  protected readonly captchaFailed = signal(false)

  protected readonly canSubmit = computed(
    () =>
      !this.submitting() &&
      this.userName().trim() !== '' &&
      this.password() !== '' &&
      (environment.useMocks || this.captchaToken() !== null)
  )

  constructor() {
    // A forced sign-out explains itself once, here.
    if (this.auth.notice() === 'staffOnly') {
      this.errorKey.set('AUTH.staffOnly')
      this.auth.clearNotice()
    }
  }

  protected submit(): void {
    if (!this.canSubmit()) return
    this.signIn({
      userName: this.userName().trim(),
      password: this.password(),
      rememberMe: false,
      recaptchaToken: this.captchaToken() ?? ''
    })
  }

  protected mockSignIn(userName: string): void {
    if (this.submitting()) return
    this.signIn({
      userName,
      password: MOCK_PASSWORD,
      rememberMe: false,
      recaptchaToken: this.captchaToken() ?? ''
    })
  }

  protected setCaptchaToken(token: string | null): void {
    this.captchaToken.set(token)
    if (token !== null) this.captchaFailed.set(false)
  }

  private signIn(request: LoginRequest): void {
    this.errorKey.set(null)
    this.submitting.set(true)
    this.auth.login(request).subscribe({
      next: () => {
        this.submitting.set(false)
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl')
        void this.router.navigateByUrl(sanitizeReturnUrl(returnUrl))
      },
      error: (err: unknown) => {
        this.submitting.set(false)
        this.errorKey.set(loginErrorKey(err))
        this.recaptcha()?.reset()
      }
    })
  }
}
