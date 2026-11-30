import { TestBed } from '@angular/core/testing'
import { ConfirmService } from '@shared/services/confirm.service'
import { TakeoverDialogService } from './takeover-dialog.service'

describe('TakeoverDialogService', () => {
  let confirm: jest.Mock
  let service: TakeoverDialogService

  beforeEach(() => {
    confirm = jest.fn()
    TestBed.configureTestingModule({
      providers: [{ provide: ConfirmService, useValue: { confirm } }]
    })
    service = TestBed.inject(TakeoverDialogService)
  })

  it('asks with the holder name and Confirm / Cancel labels', async () => {
    confirm.mockResolvedValue(true)
    await expect(service.confirm('Sara')).resolves.toBe(true)
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'SUPPORT.takeover.message',
        params: { name: 'Sara' },
        acceptLabel: 'SUPPORT.takeover.confirm',
        rejectLabel: 'SUPPORT.takeover.cancel',
        focus: 'reject'
      })
    )
  })

  it('resolves false on Cancel', async () => {
    confirm.mockResolvedValue(false)
    await expect(service.confirm('Sara')).resolves.toBe(false)
  })

  it('asks again with a new name', async () => {
    confirm.mockResolvedValue(false)
    await service.confirm('Sara')
    await service.confirm('Omar')
    expect(confirm.mock.calls[1][0].params).toEqual({ name: 'Omar' })
  })
})
