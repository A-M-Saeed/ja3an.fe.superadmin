import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  inject,
  input,
  output,
  viewChild
} from '@angular/core'
import { environment } from '@environment/environment'
import { FixedCaptchaToken } from './fixed-captcha-token'
import { GreCaptcha, loadRecaptcha } from './recaptcha-loader'

/**
 * Google reCAPTCHA v2 checkbox. Loads the script on demand, emits the token
 * and a `hasToken` state, emits `loadFailed` when the script cannot load and
 * can be `reset()` after a failed attempt. The backend does not enforce it
 * (plan risk R-1). When a `FixedCaptchaToken` is set at start-up, nothing is
 * rendered or loaded and that token is reported at once.
 */
@Component({
  selector: 'app-recaptcha',
  template: '<div #host></div>',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RecaptchaComponent implements OnInit {
  readonly siteKey = input(environment.reCaptchaSiteKey)

  readonly tokenChange = output<string | null>()
  readonly hasToken = output<boolean>()
  readonly loadFailed = output<void>()

  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host')
  private readonly fixed = inject(FixedCaptchaToken)
  private grecaptcha: GreCaptcha | null = null
  private widgetId: number | null = null
  private destroyed = false

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.destroyed = true))
  }

  ngOnInit(): void {
    const fixed = this.fixed.token()
    if (fixed !== null) {
      this.setToken(fixed)
      return
    }
    loadRecaptcha().then(
      (g) => {
        if (this.destroyed) return
        this.grecaptcha = g
        this.widgetId = g.render(this.host().nativeElement, {
          sitekey: this.siteKey(),
          callback: (token) => this.setToken(token),
          'expired-callback': () => this.setToken(null),
          'error-callback': () => this.setToken(null)
        })
      },
      () => {
        if (!this.destroyed) this.loadFailed.emit()
      }
    )
  }

  /** Clears the challenge and the token (call after a failed sign-in). */
  reset(): void {
    if (this.fixed.token() !== null) return
    if (this.grecaptcha && this.widgetId !== null) {
      this.grecaptcha.reset(this.widgetId)
    }
    this.setToken(null)
  }

  private setToken(token: string | null): void {
    this.tokenChange.emit(token)
    this.hasToken.emit(token !== null)
  }
}
