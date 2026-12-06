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
import { ToasterService } from '../../../shared/services/toaster.service'
import { SHOW_SUCCESS_TOAST } from '../http-context'
import { successInterceptor } from './success.interceptor'

describe('successInterceptor', () => {
  const toaster = { success: jest.fn() }
  let http: HttpClient
  let backend: HttpTestingController

  beforeEach(() => {
    toaster.success.mockClear()
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([successInterceptor])),
        provideHttpClientTesting(),
        { provide: ToasterService, useValue: toaster }
      ]
    })
    http = TestBed.inject(HttpClient)
    backend = TestBed.inject(HttpTestingController)
  })

  it('is silent by default', () => {
    http.post('/a', {}).subscribe()
    backend.expectOne('/a').flush({})
    expect(toaster.success).not.toHaveBeenCalled()
  })

  it('shows the success toast once when SHOW_SUCCESS_TOAST is set', () => {
    http
      .post(
        '/a',
        {},
        {
          context: new HttpContext().set(SHOW_SUCCESS_TOAST, 'TOAST.saved')
        }
      )
      .subscribe()
    backend.expectOne('/a').flush({})
    expect(toaster.success).toHaveBeenCalledTimes(1)
    expect(toaster.success).toHaveBeenCalledWith('TOAST.saved')
  })

  it('shows nothing when the call fails', () => {
    http
      .post(
        '/a',
        {},
        {
          context: new HttpContext().set(SHOW_SUCCESS_TOAST, 'TOAST.saved')
        }
      )
      .subscribe({ error: () => undefined })
    backend.expectOne('/a').flush(null, { status: 500, statusText: 'x' })
    expect(toaster.success).not.toHaveBeenCalled()
  })
})
