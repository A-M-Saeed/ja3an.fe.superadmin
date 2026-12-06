import { TestBed } from '@angular/core/testing'
import {
  deriveStatus,
  isUrgent,
  tableOf
} from '../../pages/support-requests/grant-rules'
import { SERVER_CLOCK_TICK_MS, ServerClock } from './server-clock.service'

const DAY = 86_400_000

describe('ServerClock', () => {
  const T0 = Date.parse('2026-11-29T12:00:00+00:00')

  beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(T0)
  })
  afterEach(() => {
    jest.useRealTimers()
  })

  const create = (): ServerClock => TestBed.inject(ServerClock)

  it('starts with offset 0 and now equal to the viewer clock', () => {
    const clock = create()
    expect(clock.offset()).toBe(0)
    expect(clock.now()).toBe(T0)
    expect(clock.nowMs()).toBe(T0)
  })

  it('sync sets offset = serverNow - Date.now() and updates now at once', () => {
    const clock = create()
    clock.sync(new Date(T0 + 5 * 60_000).toISOString())
    expect(clock.offset()).toBe(5 * 60_000)
    expect(clock.now()).toBe(T0 + 5 * 60_000)
  })

  it('accepts offsets in the instant, epoch ms and Date', () => {
    const clock = create()
    clock.sync('2026-11-29T14:00:30+02:00')
    expect(clock.offset()).toBe(30_000)
    clock.sync(T0 - 1000)
    expect(clock.offset()).toBe(-1000)
    clock.sync(new Date(T0 + 2000))
    expect(clock.offset()).toBe(2000)
  })

  it('ignores null, undefined and invalid instants', () => {
    const clock = create()
    clock.sync(T0 + 1000)
    clock.sync(null)
    clock.sync(undefined)
    clock.sync('not a date')
    clock.sync(Number.NaN)
    expect(clock.offset()).toBe(1000)
  })

  it('ticks every 15 s and keeps the offset', () => {
    const clock = create()
    clock.sync(T0 + 60_000)
    jest.advanceTimersByTime(SERVER_CLOCK_TICK_MS - 1)
    expect(clock.now()).toBe(T0 + 60_000)
    jest.advanceTimersByTime(1)
    expect(clock.now()).toBe(T0 + 60_000 + SERVER_CLOCK_TICK_MS)
    jest.advanceTimersByTime(SERVER_CLOCK_TICK_MS)
    expect(clock.now()).toBe(T0 + 60_000 + 2 * SERVER_CLOCK_TICK_MS)
  })

  it('the tick period is 15 s', () => {
    expect(SERVER_CLOCK_TICK_MS).toBe(15_000)
  })

  it('stops ticking when the injector is destroyed', () => {
    const clock = create()
    TestBed.resetTestingModule()
    const before = clock.now()
    jest.advanceTimersByTime(60_000)
    expect(clock.now()).toBe(before)
  })

  describe('viewer clock skew is ignored by the grant rules', () => {
    it('a viewer clock 3 days fast still gives the server verdict', () => {
      const serverNow = T0
      const createdAt = serverNow - 2 * DAY
      const grant = {
        id: 'g',
        createdAt,
        expiresAt: createdAt + 7 * DAY,
        status: 'New' as const
      }
      // the viewer's clock runs 3 days ahead of the server
      jest.setSystemTime(serverNow + 3 * DAY)
      const clock = create()
      clock.sync(serverNow)
      expect(clock.nowMs()).toBe(serverNow)
      expect(tableOf(grant, clock.nowMs())).toBe('new')
      expect(tableOf(grant, Date.now())).toBe('all')
    })

    it('a viewer clock 1 day slow does not delay the boundary', () => {
      const serverNow = T0
      const createdAt = serverNow - 6.5 * DAY
      const grant = {
        id: 'g',
        createdAt,
        expiresAt: createdAt + 7 * DAY,
        status: 'New' as const
      }
      jest.setSystemTime(serverNow - DAY)
      const clock = create()
      clock.sync(serverNow)
      expect(isUrgent(grant, clock.nowMs())).toBe(true)
      expect(isUrgent(grant, Date.now())).toBe(false)
    })
  })

  describe('rows crossing the 1, 3 and 7 day boundaries after a tick', () => {
    it('now reaches each boundary through ticks alone', () => {
      const clock = create()
      clock.sync(T0)
      const grant = {
        id: 'g',
        createdAt: T0 - 3 * DAY + 20_000,
        expiresAt: T0 - 3 * DAY + 20_000 + 7 * DAY,
        status: 'New' as const
      }
      expect(tableOf(grant, clock.now())).toBe('new')
      jest.advanceTimersByTime(SERVER_CLOCK_TICK_MS)
      expect(tableOf(grant, clock.now())).toBe('new')
      jest.advanceTimersByTime(SERVER_CLOCK_TICK_MS)
      expect(tableOf(grant, clock.now())).toBe('all')

      const nearExpiry = {
        id: 'h',
        createdAt: T0 - 7 * DAY + 10_000,
        expiresAt: T0 + 10_000,
        status: 'InProgress' as const
      }
      expect(deriveStatus(nearExpiry, clock.now())).toBe('Expired')
    })

    it('a sync that moves the clock forward crosses a boundary at once', () => {
      const clock = create()
      const grant = {
        id: 'g',
        createdAt: T0,
        expiresAt: T0 + 7 * DAY,
        status: 'New' as const
      }
      expect(isUrgent(grant, clock.now())).toBe(false)
      clock.sync(T0 + 6 * DAY + 60_000)
      expect(isUrgent(grant, clock.now())).toBe(true)
    })
  })
})
