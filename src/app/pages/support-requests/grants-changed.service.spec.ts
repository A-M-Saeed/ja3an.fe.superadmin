import { TestBed } from '@angular/core/testing'
import { GrantsChangedService } from './grants-changed.service'

describe('GrantsChangedService', () => {
  it('emits on notify', () => {
    const service = TestBed.inject(GrantsChangedService)
    const seen = jest.fn()
    service.changed$.subscribe(seen)
    service.notify()
    service.notify()
    expect(seen).toHaveBeenCalledTimes(2)
  })
})
