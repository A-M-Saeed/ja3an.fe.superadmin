import { TestBed } from '@angular/core/testing'
import { environment } from '@environment/environment'
import { FixedCaptchaToken } from './fixed-captcha-token'
import { RecaptchaComponent } from './recaptcha.component'
import { loadRecaptcha } from './recaptcha-loader'

jest.mock('./recaptcha-loader', () => ({ loadRecaptcha: jest.fn() }))

interface RenderOptions {
  sitekey: string
  callback: (token: string) => void
  'expired-callback': () => void
  'error-callback': () => void
}

describe('RecaptchaComponent', () => {
  const loadMock = loadRecaptcha as jest.Mock
  const grecaptcha = { render: jest.fn(), reset: jest.fn() }

  const create = () => {
    const fixture = TestBed.createComponent(RecaptchaComponent)
    const tokens: (string | null)[] = []
    const states: boolean[] = []
    const failures: unknown[] = []
    fixture.componentInstance.tokenChange.subscribe((t) => tokens.push(t))
    fixture.componentInstance.hasToken.subscribe((s) => states.push(s))
    fixture.componentInstance.loadFailed.subscribe((v) => failures.push(v))
    fixture.detectChanges()
    return { fixture, tokens, states, failures }
  }

  beforeEach(() => {
    grecaptcha.render.mockReset().mockReturnValue(7)
    grecaptcha.reset.mockReset()
    loadMock.mockReset().mockResolvedValue(grecaptcha)
  })

  it('renders the challenge with the site key and emits the token', async () => {
    const { tokens, states } = create()
    await Promise.resolve()
    expect(grecaptcha.render).toHaveBeenCalledTimes(1)
    const options = grecaptcha.render.mock.calls[0][1] as RenderOptions
    expect(options.sitekey).toBe(environment.reCaptchaSiteKey)
    options.callback('tok-123')
    expect(tokens).toEqual(['tok-123'])
    expect(states).toEqual([true])
  })

  it('reports no token when the token expires or errors', async () => {
    const { tokens, states } = create()
    await Promise.resolve()
    const options = grecaptcha.render.mock.calls[0][1] as RenderOptions
    options.callback('tok')
    options['expired-callback']()
    options['error-callback']()
    expect(tokens).toEqual(['tok', null, null])
    expect(states).toEqual([true, false, false])
  })

  it('emits loadFailed when the script cannot load', async () => {
    loadMock.mockRejectedValue(new Error('blocked'))
    const { failures } = create()
    await Promise.resolve()
    await Promise.resolve()
    expect(failures).toHaveLength(1)
    expect(grecaptcha.render).not.toHaveBeenCalled()
  })

  it('reset() clears the widget and the token', async () => {
    const { fixture, tokens, states } = create()
    await Promise.resolve()
    const options = grecaptcha.render.mock.calls[0][1] as RenderOptions
    options.callback('tok')
    fixture.componentInstance.reset()
    expect(grecaptcha.reset).toHaveBeenCalledWith(7)
    expect(tokens).toEqual(['tok', null])
    expect(states).toEqual([true, false])
  })

  it('loads Google and reports no token by itself without a fixed token', () => {
    const { tokens } = create()
    expect(loadMock).toHaveBeenCalledTimes(1)
    expect(tokens).toEqual([])
  })

  it('does not load Google and reports the fixed token when one is set', () => {
    TestBed.inject(FixedCaptchaToken).token.set('fixed-token')
    const { tokens, states, fixture } = create()
    expect(loadMock).not.toHaveBeenCalled()
    expect(tokens).toEqual(['fixed-token'])
    expect(states).toEqual([true])
    fixture.componentInstance.reset()
    expect(tokens).toEqual(['fixed-token'])
    expect(grecaptcha.reset).not.toHaveBeenCalled()
  })
})
