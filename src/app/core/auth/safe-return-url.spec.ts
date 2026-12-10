import { sanitizeReturnUrl } from './safe-return-url'

describe('sanitizeReturnUrl', () => {
  it.each([
    '/revenue',
    '/data-quality',
    '/support-requests/3fa85f64-5717-4562-b3fc-2c963f66afa6',
    '/restaurants/3fa85f64/edit/9b2e1c',
    '/users?role=owner&page=2',
    '/restaurants-revenue#top',
    '/restaurants-sales#top'
  ])('accepts %s', (url) => {
    expect(sanitizeReturnUrl(url)).toBe(url)
  })

  it.each([
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    '\\\\evil.example',
    'javascript:alert(1)',
    'data:text/html,x',
    '/revenue\u0000',
    '/revenue\n',
    '/nope',
    '/',
    '',
    null,
    undefined
  ])('falls back to /revenue for %p', (url) => {
    expect(sanitizeReturnUrl(url)).toBe('/revenue')
  })
})
