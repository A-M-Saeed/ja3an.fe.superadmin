import { TestBed } from '@angular/core/testing'
import type {
  ActivatedRouteSnapshot,
  RouterStateSnapshot
} from '@angular/router'
import { AuthService } from '@core/auth/auth.service'
import { ConfirmService } from '@shared/services/confirm.service'
import { unsavedChangesGuard } from './unsaved-changes.guard'
import { UnsavedChangesService } from './unsaved-changes.service'

describe('unsavedChangesGuard', () => {
  const confirm = jest.fn()

  const run = () =>
    TestBed.runInInjectionContext(() =>
      unsavedChangesGuard(
        {},
        {} as ActivatedRouteSnapshot,
        {} as RouterStateSnapshot,
        {} as RouterStateSnapshot
      )
    )

  beforeEach(() => {
    confirm.mockReset()
    TestBed.configureTestingModule({
      providers: [
        { provide: ConfirmService, useValue: { confirm } },
        {
          provide: AuthService,
          useValue: { registerSessionEndHook: () => () => undefined }
        }
      ]
    })
  })

  it('allows leaving without asking when nothing is unsaved', async () => {
    await expect(run()).resolves.toBe(true)
    expect(confirm).not.toHaveBeenCalled()
  })

  it('asks Stay or Leave with Stay focused; Stay blocks', async () => {
    TestBed.inject(UnsavedChangesService).register({
      sectionKey: 'a',
      label: 'A',
      getText: () => 't'
    })
    confirm.mockResolvedValue(false)
    await expect(run()).resolves.toBe(false)
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        acceptLabel: 'COMMON.unsaved.leave',
        rejectLabel: 'COMMON.unsaved.stay',
        focus: 'reject'
      })
    )
    expect(TestBed.inject(UnsavedChangesService).hasUnsaved()).toBe(true)
  })

  it('Leave allows navigation and clears the registrations', async () => {
    const unsaved = TestBed.inject(UnsavedChangesService)
    unsaved.register({ sectionKey: 'a', label: 'A', getText: () => 't' })
    confirm.mockResolvedValue(true)
    await expect(run()).resolves.toBe(true)
    expect(unsaved.hasUnsaved()).toBe(false)
  })
})
