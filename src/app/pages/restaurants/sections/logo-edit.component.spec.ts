import { makeBasics } from '../restaurants-testing'
import {
  LOGO_MAX_BYTES,
  LogoEditComponent,
  logoFileError
} from './logo-edit.component'
import {
  okResponse,
  settle,
  setupEditForm,
  type EditHarness
} from './edit-forms-testing'

const file = (name: string, type: string, size = 1000): File => {
  const f = new File(['x'], name, { type })
  Object.defineProperty(f, 'size', { value: size })
  return f
}

function pick(el: HTMLElement, f: File): void {
  const input = el.querySelector<HTMLInputElement>('input[type="file"]')!
  Object.defineProperty(input, 'files', { value: [f], configurable: true })
  input.dispatchEvent(new Event('change'))
}

describe('LogoEditComponent', () => {
  let h: EditHarness<LogoEditComponent>
  const el = (): HTMLElement => h.fixture.nativeElement

  beforeEach(async () => {
    h = await setupEditForm(LogoEditComponent)
    h.api['uploadLogo'].mockReturnValue(
      okResponse({ logoUrl: 'https://cdn.example.com/new.png' })
    )
  })

  it('has one file input that takes only JPG and PNG and shows the rules', () => {
    const inputs = el().querySelectorAll('input[type="file"]')
    expect(inputs).toHaveLength(1)
    expect(inputs[0].getAttribute('accept')).toBe('image/jpeg,image/png')
    expect(inputs[0].hasAttribute('multiple')).toBe(false)
    expect(el().textContent).toContain(
      'One image only, JPG or PNG, up to 2 MB.'
    )
  })

  it('uploads a valid PNG through the logo target and shows the saved text', async () => {
    const png = file('logo.png', 'image/png')
    pick(el(), png)
    await settle(h.fixture)
    expect(h.save.mock.calls[0].slice(0, 2)).toEqual(['logo', 'basics'])
    expect(h.api['uploadLogo']).toHaveBeenCalledWith('g1', png)
  })

  it.each([
    ['logo.webp', 'image/webp'],
    ['logo.gif', 'image/gif'],
    ['logo.pdf', 'application/pdf']
  ])('rejects %s before any request', async (name, type) => {
    pick(el(), file(name, type))
    await settle(h.fixture)
    expect(el().textContent).toContain('The logo must be a JPG or PNG image.')
    expect(h.api['uploadLogo']).not.toHaveBeenCalled()
  })

  it('rejects a file larger than 2 MB and accepts exactly 2 MB', async () => {
    pick(el(), file('big.jpg', 'image/jpeg', LOGO_MAX_BYTES + 1))
    await settle(h.fixture)
    expect(el().textContent).toContain('The logo must not be larger than 2 MB.')
    expect(h.api['uploadLogo']).not.toHaveBeenCalled()
    pick(el(), file('ok.jpg', 'image/jpeg', LOGO_MAX_BYTES))
    await settle(h.fixture)
    expect(h.api['uploadLogo']).toHaveBeenCalledTimes(1)
    expect(el().textContent).not.toContain('must not be larger')
  })

  it('classifies files by type then size', () => {
    expect(logoFileError(file('a.jpeg', 'image/jpeg'))).toBeNull()
    expect(logoFileError(file('a.png', '', 10))).toBeNull()
    expect(logoFileError(file('a.webp', ''))).toBe('type')
    expect(logoFileError(file('a.png', 'image/png', LOGO_MAX_BYTES + 1))).toBe(
      'size'
    )
  })

  it('shows the logo URL exactly as received (no query string added)', async () => {
    const url = 'https://cdn.example.com/logo.png?X-Amz-Signature=abc'
    h.basics.set(makeBasics({ logoUrl: url }))
    await settle(h.fixture)
    expect(el().querySelector('img')!.getAttribute('src')).toBe(url)
    h.basics.set(makeBasics({ logoUrl: 'https://cdn.example.com/new.png' }))
    await settle(h.fixture)
    expect(el().querySelector('img')!.getAttribute('src')).toBe(
      'https://cdn.example.com/new.png'
    )
  })

  it('refetches the section on an image error', async () => {
    el().querySelector('img')!.dispatchEvent(new Event('error'))
    expect(h.details.refreshOnLogoError).toHaveBeenCalledTimes(1)
  })

  it('shows a no-logo text and no gallery when there is no logo', async () => {
    h.basics.set(makeBasics({ logoUrl: null }))
    await settle(h.fixture)
    expect(el().querySelector('img')).toBeNull()
    expect(el().textContent).toContain('No logo')
  })

  it('shows the section failure message', async () => {
    h.states['logo'].set({
      status: 'error',
      message: 'Upload failed',
      fieldErrors: {}
    })
    await settle(h.fixture)
    expect(el().textContent).toContain('Upload failed')
  })
})
