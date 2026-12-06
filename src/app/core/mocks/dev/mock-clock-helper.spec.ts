import { Injector } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { ServerClock } from '../../time/server-clock.service'
import { mockShiftMs } from '../mock-clock'
import { installMockStateReset } from '../testing/reset-mock-state'
import {
  SaMockClockHelper,
  createMockClockHelper,
  parseDuration
} from './mock-clock-helper'

const MIN = 60_000
const DAY = 24 * 60 * MIN

describe('saMockClock helper', () => {
  installMockStateReset()
  let helper: SaMockClockHelper
  let clock: ServerClock

  beforeEach(() => {
    clock = TestBed.inject(ServerClock)
    helper = createMockClockHelper(TestBed.inject(Injector))
  })

  it('parses durations', () => {
    expect(parseDuration('2m')).toBe(2 * MIN)
    expect(parseDuration('1d')).toBe(DAY)
    expect(parseDuration('90s')).toBe(90_000)
    expect(parseDuration('3h')).toBe(3 * 60 * MIN)
    expect(() => parseDuration('soon')).toThrow()
  })

  it("advance('2m') shifts the mock clock and the server clock", () => {
    helper.advance('2m')
    expect(mockShiftMs()).toBe(2 * MIN)
    expect(Math.abs(clock.offset() - 2 * MIN)).toBeLessThan(1000)
    expect(Math.abs(clock.now() - (Date.now() + 2 * MIN))).toBeLessThan(1000)
  })

  it("advance('1d') adds to the existing shift", () => {
    helper.advance('2m')
    helper.advance('1d')
    expect(mockShiftMs()).toBe(2 * MIN + DAY)
    expect(Math.abs(clock.offset() - (2 * MIN + DAY))).toBeLessThan(1000)
  })

  it('reset() returns both clocks to real time', () => {
    helper.advance('1d')
    helper.reset()
    expect(mockShiftMs()).toBe(0)
    expect(Math.abs(clock.offset())).toBeLessThan(1000)
  })
})
