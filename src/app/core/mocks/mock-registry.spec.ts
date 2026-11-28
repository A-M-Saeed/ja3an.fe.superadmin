import { Injector } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { MockAdminSwitchComponent } from './dev/mock-admin-switch/mock-admin-switch.component'
import * as noop from './mock-registry.noop'
import * as real from './mock-registry'

describe('mock registry', () => {
  it('the real registry resolves the switch component class', async () => {
    expect(await real.loadMockAdminSwitch()).toBe(MockAdminSwitchComponent)
  })

  it('the noop registry resolves null and installs nothing', async () => {
    const win = window as unknown as Record<string, unknown>
    delete win['saMockLog']
    expect(await noop.loadMockAdminSwitch()).toBeNull()
    expect(await noop.installMockDevTools()).toBeUndefined()
    expect(win['saMockLog']).toBeUndefined()
    const injector = TestBed.inject(Injector)
    expect(await noop.loadMockAuthApi(injector)).toBeNull()
    expect(await noop.loadMockNotificationsApi(injector)).toBeNull()
  })

  it('the real registry installs the saMockLog helper', async () => {
    const win = window as unknown as Record<string, unknown>
    delete win['saMockLog']
    await TestBed.runInInjectionContext(() => real.installMockDevTools())
    expect(win['saMockLog']).toBeDefined()
    delete win['saMockLog']
  })
})
