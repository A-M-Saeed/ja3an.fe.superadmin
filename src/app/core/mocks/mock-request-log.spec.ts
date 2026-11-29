import { Injector } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import {
  clearMockCallLog,
  mockCallCounts,
  mockCallEntries,
  recordMockCall
} from './dev/mock-request-log'
import {
  SaMockLogHelper,
  installMockDevTools
} from './dev/install-mock-dev-tools'
import { resetSuperAdminMockState } from './mock-store'

describe('mock request log', () => {
  beforeEach(() => resetSuperAdminMockState())

  it('counts calls by name, lists entries and clears', () => {
    recordMockCall('Revenue.getSummary')
    recordMockCall('Revenue.getSummary')
    recordMockCall('Users.search')
    expect(mockCallCounts()).toEqual({
      'Revenue.getSummary': 2,
      'Users.search': 1
    })
    expect(mockCallEntries()).toEqual([
      { call: 'Revenue.getSummary', count: 2 },
      { call: 'Users.search', count: 1 }
    ])
    clearMockCallLog()
    expect(mockCallCounts()).toEqual({})
  })

  it('persists under sa.mock.requestLog', () => {
    recordMockCall('A')
    expect(
      JSON.parse(localStorage.getItem('sa.mock.requestLog') ?? '{}')
    ).toEqual({
      A: 1
    })
  })

  it('installs window.saMockLog', () => {
    installMockDevTools(TestBed.inject(Injector))
    const helper = (window as unknown as Record<string, SaMockLogHelper>)[
      'saMockLog'
    ]
    recordMockCall('B')
    expect(helper.counts()).toEqual({ B: 1 })
    helper.clear()
    expect(helper.entries()).toEqual([])
    delete (window as unknown as Record<string, unknown>)['saMockLog']
  })
})
