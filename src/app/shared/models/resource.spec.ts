import { HttpErrorResponse } from '@angular/common/http'
import { Subject, of, throwError } from 'rxjs'
import { connectResource, createResource, isReloading } from './resource'

describe('connectResource', () => {
  it('goes idle -> loading -> ready', () => {
    const r = createResource<number>()
    expect(r().status).toBe('idle')
    const s = new Subject<number>()
    connectResource(r, s)
    expect(r().status).toBe('loading')
    s.next(1)
    expect(r()).toEqual({ status: 'ready', data: 1, errorCode: null })
  })

  it('a new load cancels the in-flight one', () => {
    const r = createResource<string>()
    const first = new Subject<string>()
    const second = new Subject<string>()
    const sub1 = connectResource(r, first)
    connectResource(r, second)
    expect(sub1.closed).toBe(true)
    expect(first.observed).toBe(false)
    first.next('stale')
    expect(r().data).toBeNull()
    second.next('fresh')
    expect(r().data).toBe('fresh')
  })

  it('keeps old data (dimmed) while reloading', () => {
    const r = createResource<number>()
    connectResource(r, of(1))
    connectResource(r, new Subject<number>())
    expect(r().status).toBe('loading')
    expect(r().data).toBe(1)
    expect(isReloading(r())).toBe(true)
  })

  it('a failed reload keeps data and sets the ApiError code', () => {
    const r = createResource<number>()
    connectResource(r, of(1))
    connectResource(
      r,
      throwError(() => new HttpErrorResponse({ status: 500 }))
    )
    expect(r()).toEqual({ status: 'error', data: 1, errorCode: 'Server' })
  })

  it('a first failure has no data and a code', () => {
    const r = createResource<number>()
    connectResource(
      r,
      throwError(() => new HttpErrorResponse({ status: 0 }))
    )
    expect(r()).toEqual({ status: 'error', data: null, errorCode: 'Network' })
  })

  it('cards are independent', () => {
    const a = createResource<number>()
    const b = createResource<number>()
    const sa = new Subject<number>()
    const sb = new Subject<number>()
    connectResource(a, sa)
    connectResource(b, sb)
    sb.error(new HttpErrorResponse({ status: 500 }))
    expect(b().status).toBe('error')
    expect(a().status).toBe('loading')
    sa.next(7)
    expect(a().data).toBe(7)
    expect(b().errorCode).toBe('Server')
  })
})
