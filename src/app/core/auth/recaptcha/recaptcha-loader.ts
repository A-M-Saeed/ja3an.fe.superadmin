/** The part of the Google reCAPTCHA v2 API this app uses. */
export interface GreCaptcha {
  render(
    container: HTMLElement,
    options: {
      sitekey: string
      callback: (token: string) => void
      'expired-callback': () => void
      'error-callback': () => void
    }
  ): number
  reset(widgetId?: number): void
}

declare global {
  interface Window {
    grecaptcha?: GreCaptcha
    __saRecaptchaReady?: () => void
  }
}

const SCRIPT_URL = 'https://www.google.com/recaptcha/api.js'
const LOAD_TIMEOUT_MS = 10_000
const READY_CALLBACK = '__saRecaptchaReady'

let pending: Promise<GreCaptcha> | null = null

/**
 * Loads the Google script on first use and resolves with `grecaptcha`. A
 * failed or timed-out (10 s) load is not cached, so the next call tries again.
 */
export function loadRecaptcha(): Promise<GreCaptcha> {
  if (pending) return pending
  const attempt = new Promise<GreCaptcha>((resolve, reject) => {
    const ready = window.grecaptcha
    if (ready && typeof ready.render === 'function') {
      resolve(ready)
      return
    }
    const fail = (message: string) => {
      clearTimeout(timer)
      reject(new Error(message))
    }
    window[READY_CALLBACK] = () => {
      clearTimeout(timer)
      if (window.grecaptcha) resolve(window.grecaptcha)
      else reject(new Error('reCAPTCHA missing after load'))
    }
    const timer = setTimeout(() => {
      document.querySelector(`script[src^="${SCRIPT_URL}"]`)?.remove()
      fail('reCAPTCHA load timed out')
    }, LOAD_TIMEOUT_MS)

    // Reuse a script tag a previous attempt left behind.
    if (document.querySelector(`script[src^="${SCRIPT_URL}"]`)) return

    const script = document.createElement('script')
    script.src = `${SCRIPT_URL}?onload=${READY_CALLBACK}&render=explicit`
    script.async = true
    script.defer = true
    script.onerror = () => {
      script.remove()
      fail('reCAPTCHA script failed to load')
    }
    document.head.appendChild(script)
  })
  pending = attempt
  attempt.catch(() => {
    if (pending === attempt) pending = null
  })
  return attempt
}

/** Test hook: forgets the cached load. */
export function resetRecaptchaLoader(): void {
  pending = null
}
