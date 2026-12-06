import {
  HttpClient,
  provideHttpClient,
  withInterceptors
} from '@angular/common/http'
import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { of } from 'rxjs'
import { ToasterService } from '../../../shared/services/toaster.service'
import { AuthService } from '../../auth/auth.service'
import { ApiError } from '../api-error'
import { apiUrl } from '../api-url'
import { KEEP_HTTP_ERROR } from '../http-context'
import { HttpContext } from '@angular/common/http'
import { errorInterceptor } from './error.interceptor'

describe('errorInterceptor', () => {
  let http: HttpClient
  let backend: HttpTestingController
  const auth = {
    refresh: jest.fn(),
    expireSession: jest.fn(),
    signOutForbidden: jest.fn()
  }
  const toaster = { error: jest.fn(), success: jest.fn() }

  const failure = (
    method: 'get' | 'post' = 'get',
    url = apiUrl('Dashboard/Revenue'),
    context?: HttpContext
  ) => {
    let result: unknown
    http
      .request(method, url, { context, body: method === 'post' ? {} : null })
      .subscribe({ next: (v) => (result = v), error: (e) => (result = e) })
    return { result: () => result }
  }

  beforeEach(() => {
    jest.clearAllMocks()
    auth.expireSession.mockResolvedValue(undefined)
    auth.signOutForbidden.mockResolvedValue(undefined)
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
        { provide: ToasterService, useValue: toaster }
      ]
    })
    http = TestBed.inject(HttpClient)
    backend = TestBed.inject(HttpTestingController)
  })

  afterEach(() => backend.verify())

  it('401 triggers one refresh and replays the request', () => {
    auth.refresh.mockReturnValue(of(true))
    const call = failure()
    backend
      .expectOne(apiUrl('Dashboard/Revenue'))
      .flush(null, { status: 401, statusText: 'Unauthorized' })
    backend.expectOne(apiUrl('Dashboard/Revenue')).flush({ ok: 1 })
    expect(auth.refresh).toHaveBeenCalledTimes(1)
    expect(call.result()).toEqual({ ok: 1 })
  })

  it('a refresh failure rethrows the 401 as ApiError', () => {
    auth.refresh.mockReturnValue(of(false))
    const call = failure()
    backend
      .expectOne(apiUrl('Dashboard/Revenue'))
      .flush(null, { status: 401, statusText: 'Unauthorized' })
    const err = call.result() as ApiError
    expect(err).toBeInstanceOf(ApiError)
    expect(err.status).toBe(401)
    expect(auth.refresh).toHaveBeenCalledTimes(1)
  })

  it('a replay that still returns 401 expires the session', () => {
    auth.refresh.mockReturnValue(of(true))
    const call = failure()
    for (let i = 0; i < 2; i++) {
      backend
        .expectOne(apiUrl('Dashboard/Revenue'))
        .flush(null, { status: 401, statusText: 'Unauthorized' })
    }
    expect(auth.refresh).toHaveBeenCalledTimes(1)
    expect(auth.expireSession).toHaveBeenCalledTimes(1)
    expect((call.result() as ApiError).status).toBe(401)
  })

  it('401 on the login URL passes the Result body through', () => {
    const body = { isSuccess: false, error: { code: 'LoginFailed' } }
    const call = failure('post', apiUrl('User/Login'))
    backend
      .expectOne(apiUrl('User/Login'))
      .flush(body, { status: 401, statusText: 'Unauthorized' })
    const err = call.result() as { status: number; error: unknown }
    expect(err.status).toBe(401)
    expect(err.error).toEqual(body)
    expect(auth.refresh).not.toHaveBeenCalled()
  })

  it('401 on the refresh URL never starts another refresh', () => {
    const call = failure('post', apiUrl('User/refreshToken'))
    backend
      .expectOne(apiUrl('User/refreshToken'))
      .flush(null, { status: 401, statusText: 'Unauthorized' })
    expect((call.result() as ApiError).status).toBe(401)
    expect(auth.refresh).not.toHaveBeenCalled()
    expect(auth.expireSession).not.toHaveBeenCalled()
  })

  it('a 403 permission denial signs out through signOutForbidden', () => {
    const call = failure()
    backend.expectOne(apiUrl('Dashboard/Revenue')).flush(
      {
        error: 'Forbidden',
        permission: 'PlatformAdministration',
        message: 'no',
        timestamp: 't'
      },
      { status: 403, statusText: 'Forbidden' }
    )
    expect(auth.signOutForbidden).toHaveBeenCalledTimes(1)
    expect((call.result() as ApiError).code).toBe('Forbidden')
  })

  it('a 403 Result body with error.code does not sign out', () => {
    const call = failure('post', apiUrl('Grants/1/Complete'))
    backend.expectOne(apiUrl('Grants/1/Complete')).flush(
      {
        isSuccess: false,
        error: { code: 'Grant.NotHolder', message: 'x' },
        validationErrors: [],
        value: { holder: { id: 'u1', name: 'Sara' } }
      },
      { status: 403, statusText: 'Forbidden' }
    )
    expect(auth.signOutForbidden).not.toHaveBeenCalled()
    const err = call.result() as ApiError
    expect(err.code).toBe('Grant.NotHolder')
    expect(err.holder?.name).toBe('Sara')
  })

  it('a 304 passes through untouched', () => {
    const call = failure()
    backend
      .expectOne(apiUrl('Dashboard/Revenue'))
      .flush(null, { status: 304, statusText: 'Not Modified' })
    expect((call.result() as { status: number }).status).toBe(304)
    expect(toaster.error).not.toHaveBeenCalled()
  })

  it('status 0 does not sign out and shows the network toast', () => {
    const call = failure()
    backend.expectOne(apiUrl('Dashboard/Revenue')).error(new ProgressEvent('x'))
    expect((call.result() as ApiError).code).toBe('Network')
    expect(auth.expireSession).not.toHaveBeenCalled()
    expect(auth.signOutForbidden).not.toHaveBeenCalled()
    expect(toaster.error).toHaveBeenCalledWith('ERRORS.Network')
  })

  it('a 500 shows a generic toast without the ProblemDetails detail', () => {
    const call = failure()
    backend
      .expectOne(apiUrl('Dashboard/Revenue'))
      .flush(
        { title: 'Boom', detail: 'stack trace secret' },
        { status: 500, statusText: 'Server Error' }
      )
    expect((call.result() as ApiError).code).toBe('Server')
    expect(toaster.error).toHaveBeenCalledTimes(1)
    expect(toaster.error).toHaveBeenCalledWith('ERRORS.Server')
    expect(JSON.stringify(toaster.error.mock.calls)).not.toContain('secret')
  })

  it('KEEP_HTTP_ERROR suppresses the toast but still rethrows ApiError', () => {
    const call = failure(
      'get',
      apiUrl('Dashboard/Revenue'),
      new HttpContext().set(KEEP_HTTP_ERROR, true)
    )
    backend
      .expectOne(apiUrl('Dashboard/Revenue'))
      .flush(null, { status: 500, statusText: 'Server Error' })
    expect(toaster.error).not.toHaveBeenCalled()
    expect(call.result()).toBeInstanceOf(ApiError)
  })
})
