import { TestBed } from '@angular/core/testing'
import { AuthService, type SessionEndHook } from '@core/auth/auth.service'
import { UnsavedChangesService } from './unsaved-changes.service'
import { UnsavedWorkDialogService } from './unsaved-work-dialog.service'

describe('UnsavedChangesService', () => {
  let hook: SessionEndHook | undefined
  const remove = jest.fn()

  const setup = () => {
    hook = undefined
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: {
            registerSessionEndHook: (h: SessionEndHook) => {
              hook = h
              return remove
            }
          }
        }
      ]
    })
    return TestBed.inject(UnsavedChangesService)
  }

  it('registers, replaces by key, unregisters and clears', () => {
    const svc = setup()
    expect(svc.hasUnsaved()).toBe(false)
    svc.register({ sectionKey: 'a', label: 'A', getText: () => 'one' })
    svc.register({ sectionKey: 'a', label: 'A', getText: () => 'two' })
    svc.register({ sectionKey: 'b', label: 'B', getText: () => 'x' })
    expect(svc.count()).toBe(2)
    expect(svc.snapshot()).toEqual([
      { sectionKey: 'a', label: 'A', text: 'two' },
      { sectionKey: 'b', label: 'B', text: 'x' }
    ])
    svc.unregister('a')
    expect(svc.hasUnsaved()).toBe(true)
    const cleared = svc.clearAll()
    expect(cleared).toHaveLength(1)
    expect(svc.hasUnsaved()).toBe(false)
  })

  it('survives a getText that throws', () => {
    const svc = setup()
    svc.register({
      sectionKey: 'a',
      label: 'A',
      getText: () => {
        throw new Error('x')
      }
    })
    expect(svc.snapshot()[0].text).toBe('')
  })

  it('warns on tab close only while there is unsaved work', () => {
    const svc = setup()
    const fire = () => {
      const e = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(e)
      return e.defaultPrevented
    }
    expect(fire()).toBe(false)
    svc.register({ sectionKey: 'a', label: 'A', getText: () => 't' })
    expect(fire()).toBe(true)
    svc.unregister('a')
    expect(fire()).toBe(false)
  })

  it('registers a session end hook that waits for the dialog and clears', async () => {
    const svc = setup()
    expect(hook).toBeDefined()
    const dialog = TestBed.inject(UnsavedWorkDialogService)
    await hook?.() // nothing unsaved: resolves without a dialog
    expect(dialog.state()).toBeNull()

    svc.register({ sectionKey: 'a', label: 'A', getText: () => 'typed' })
    let done = false
    const pending = hook?.()?.then(() => (done = true))
    expect(dialog.state()?.messageKey).toBe('COMMON.unsaved.sessionEnd')
    expect(dialog.state()?.items[0].text).toBe('typed')
    expect(svc.hasUnsaved()).toBe(false)
    await Promise.resolve()
    expect(done).toBe(false)
    dialog.close()
    await pending
    expect(done).toBe(true)
  })

  it('removes the hook and listener when destroyed', () => {
    const svc = setup()
    svc.register({ sectionKey: 'a', label: 'A', getText: () => 't' })
    TestBed.resetTestingModule()
    expect(remove).toHaveBeenCalled()
  })
})
