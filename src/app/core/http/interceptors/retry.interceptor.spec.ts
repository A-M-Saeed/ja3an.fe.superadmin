import {
  HttpClient,
  HttpContext,
  provideHttpClient,
  withInterceptors
} from '@angular/common/http'
import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { toApiError } from '../api-error'
import { LONG_TIMEOUT, SKIP_RETRY } from '../http-context'
import { retryInterceptor } from './retry.interceptor'

describe('retryInterceptor', () => {
  let http: HttpClient
  let backend: HttpTestingController

  beforeEach(() => {
    jest.useFakeTimers()
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([retryInterceptor])),
        provideHttpClientTesting()
      ]
    })
    http = TestBed.inject(HttpClient)
    backend = TestBed.inject(HttpTestingController)
  })

  afterEach(() => {
    backend.verify({ ignoreCancelled: true })
    jest.useRealTimers()
  })

  const fail500 = () =>
    backend.expectOne('/a').flush(null, { status: 500, statusText: 'x' })

  it('retries a GET twice on 5xx, one second apart, then fails', () => {
    let error: unknown
    http.get('/a').subscribe({ error: (e) => (error = e) })
    fail500()
    jest.advanceTimersByTime(1000)
    fail500()
    jest.advanceTimersByTime(1000)
    fail500()
    expect((error as { status: number }).status).toBe(500)
  })

  it('retries a GET on status 0 and succeeds on the second attempt', () => {
    let result: unknown
    http.get('/a').subscribe((v) => (result = v))
    backend.expectOne('/a').error(new ProgressEvent('x'))
    jest.advanceTimersByTime(1000)
    backend.expectOne('/a').flush({ ok: 1 })
    expect(result).toEqual({ ok: 1 })
  })

  it('does not retry a 4xx', () => {
    http.get('/a').subscribe({ error: () => undefined })
    backend.expectOne('/a').flush(null, { status: 404, statusText: 'x' })
    jest.advanceTimersByTime(5000)
  })

  it.each(['post', 'put', 'delete', 'patch'] as const)(
    'never retries %s',
    (method) => {
      http.request(method, '/a', { body: {} }).subscribe({
        error: () => undefined
      })
      fail500()
      jest.advanceTimersByTime(5000)
    }
  )

  it('SKIP_RETRY disables the retry', () => {
    http
      .get('/a', { context: new HttpContext().set(SKIP_RETRY, true) })
      .subscribe({ error: () => undefined })
    fail500()
    jest.advanceTimersByTime(5000)
  })

  it('times out after 15 s as status 0 / Network', () => {
    let error: unknown
    http
      .get('/a', { context: new HttpContext().set(SKIP_RETRY, true) })
      .subscribe({ error: (e) => (error = e) })
    jest.advanceTimersByTime(14_999)
    expect(error).toBeUndefined()
    jest.advanceTimersByTime(1)
    const api = toApiError(error)
    expect(api.status).toBe(0)
    expect(api.code).toBe('Network')
  })

  it('LONG_TIMEOUT extends the timeout to 60 s', () => {
    let error: unknown
    http
      .get('/a', {
        context: new HttpContext().set(LONG_TIMEOUT, true).set(SKIP_RETRY, true)
      })
      .subscribe({ error: (e) => (error = e) })
    jest.advanceTimersByTime(59_999)
    expect(error).toBeUndefined()
    jest.advanceTimersByTime(1)
    expect(toApiError(error).code).toBe('Network')
    backend.expectOne('/a')
  })

  it('does not time out once the response arrived', () => {
    let result: unknown
    http.get('/a').subscribe((v) => (result = v))
    backend.expectOne('/a').flush({ ok: 1 })
    jest.advanceTimersByTime(120_000)
    expect(result).toEqual({ ok: 1 })
  })
})
