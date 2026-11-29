import { Injectable, signal } from '@angular/core'

/**
 * A captcha token that is supplied from outside, so no Google script is
 * needed. It is `null` unless something sets it at start-up; production code
 * never sets it, so the real reCAPTCHA path is always used there.
 */
@Injectable({ providedIn: 'root' })
export class FixedCaptchaToken {
  readonly token = signal<string | null>(null)
}
