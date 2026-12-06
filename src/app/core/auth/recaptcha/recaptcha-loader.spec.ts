import { loadRecaptcha, resetRecaptchaLoader } from './recaptcha-loader'

const scripts = () =>
  document.head.querySelectorAll(
    'script[src^="https://www.google.com/recaptcha"]'
  )

describe('loadRecaptcha', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    resetRecaptchaLoader()
    delete window.grecaptcha
    document.head.innerHTML = ''
  })

  afterEach(() => {
    jest.useRealTimers()
    document.head.innerHTML = ''
  })

  it('rejects after 10 s and the next call retries', async () => {
    const first = loadRecaptcha()
    const caught = first.catch((e: Error) => e.message)
    jest.advanceTimersByTime(10_000)
    expect(await caught).toMatch(/timed out/)
    expect(scripts().length).toBe(0)
    loadRecaptcha().catch(() => undefined)
    expect(scripts().length).toBe(1)
    jest.advanceTimersByTime(10_000)
  })

  it('resolves on the ready callback before the timeout', async () => {
    const p = loadRecaptcha()
    window.grecaptcha = { render: jest.fn(), reset: jest.fn() }
    window.__saRecaptchaReady?.()
    await expect(p).resolves.toBe(window.grecaptcha)
    jest.advanceTimersByTime(20_000)
  })

  it('reuses an existing script tag instead of injecting a second one', () => {
    const existing = document.createElement('script')
    existing.src = 'https://www.google.com/recaptcha/api.js?onload=x'
    document.head.appendChild(existing)
    loadRecaptcha().catch(() => undefined)
    expect(scripts().length).toBe(1)
    jest.advanceTimersByTime(10_000)
  })
})
