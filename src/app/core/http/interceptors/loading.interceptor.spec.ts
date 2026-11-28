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
import { SKIP_LOADER } from '../http-context'
import { LoadingService } from '../loading.service'
import { loadingInterceptor } from './loading.interceptor'

describe('loadingInterceptor', () => {
  let http: HttpClient
  let backend: HttpTestingController
  let loading: LoadingService

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([loadingInterceptor])),
        provideHttpClientTesting()
      ]
    })
    http = TestBed.inject(HttpClient)
    backend = TestBed.inject(HttpTestingController)
    loading = TestBed.inject(LoadingService)
  })

  it('counts up while a request is in flight and down on success', () => {
    http.get('/a').subscribe()
    http.get('/b').subscribe()
    expect(loading.pending()).toBe(2)
    expect(loading.isLoading()).toBe(true)
    backend.expectOne('/a').flush({})
    expect(loading.pending()).toBe(1)
    backend.expectOne('/b').flush({})
    expect(loading.pending()).toBe(0)
    expect(loading.isLoading()).toBe(false)
  })

  it('counts down on error', () => {
    http.get('/a').subscribe({ error: () => undefined })
    expect(loading.pending()).toBe(1)
    backend.expectOne('/a').flush(null, { status: 500, statusText: 'x' })
    expect(loading.pending()).toBe(0)
  })

  it('ignores a request with SKIP_LOADER', () => {
    http
      .get('/a', { context: new HttpContext().set(SKIP_LOADER, true) })
      .subscribe()
    expect(loading.pending()).toBe(0)
    backend.expectOne('/a').flush({})
    expect(loading.pending()).toBe(0)
  })
})
