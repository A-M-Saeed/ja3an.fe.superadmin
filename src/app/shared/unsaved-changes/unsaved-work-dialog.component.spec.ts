import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { TestBed } from '@angular/core/testing'
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco'
import { firstValueFrom } from 'rxjs'
import { UnsavedWorkDialogComponent } from './unsaved-work-dialog.component'
import { UnsavedWorkDialogService } from './unsaved-work-dialog.service'

describe('UnsavedWorkDialogComponent', () => {
  const writeText = jest.fn()

  const setup = async () => {
    TestBed.configureTestingModule({
      imports: [
        UnsavedWorkDialogComponent,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              COMMON: {
                close: 'Close',
                unsaved: {
                  workTitle: 'Unsaved work',
                  workIntro: 'Copy now',
                  copy: 'Copy text',
                  copied: 'Copied',
                  copyFailed: 'Failed',
                  sessionEnd: 'Session ended'
                }
              }
            },
            ar: {}
          },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [provideNoopAnimations()]
    })
    await firstValueFrom(TestBed.inject(TranslocoService).load('en'))
    const fixture = TestBed.createComponent(UnsavedWorkDialogComponent)
    await fixture.whenStable()
    return fixture
  }

  const body = () => document.body.textContent ?? ''
  const button = (label: string) =>
    [...document.querySelectorAll('button')].find((b) =>
      b.textContent?.includes(label)
    ) as HTMLButtonElement | undefined

  beforeEach(() => {
    writeText.mockReset()
    Object.assign(navigator, { clipboard: { writeText } })
  })

  it('is hidden until shown, then lists the text per section', async () => {
    const fixture = await setup()
    expect(body()).not.toContain('Unsaved work')
    const dialog = TestBed.inject(UnsavedWorkDialogService)
    void dialog.show({
      message: 'Taken over by Sara',
      items: [
        { sectionKey: 'a', label: 'Basics', text: 'hello' },
        { sectionKey: 'b', label: 'Empty', text: '  ' },
        { sectionKey: 'c', label: 'Notes', text: 'world' }
      ]
    })
    fixture.detectChanges()
    await fixture.whenStable()
    expect(body()).toContain('Taken over by Sara')
    expect(body()).toContain('Basics')
    expect(body()).toContain('hello')
    expect(body()).toContain('Notes')
    expect(body()).not.toContain('Empty')
  })

  it('is blocking: no close icon', async () => {
    const fixture = await setup()
    void TestBed.inject(UnsavedWorkDialogService).show({
      messageKey: 'COMMON.unsaved.sessionEnd',
      items: [{ sectionKey: 'a', label: 'A', text: 't' }]
    })
    fixture.detectChanges()
    await fixture.whenStable()
    expect(body()).toContain('Session ended')
    expect(document.querySelector('.p-dialog-close-button')).toBeNull()
  })

  it('copies the typed text and announces it', async () => {
    writeText.mockResolvedValue(undefined)
    const fixture = await setup()
    void TestBed.inject(UnsavedWorkDialogService).show({
      message: 'm',
      items: [
        { sectionKey: 'a', label: 'Basics', text: 'hello' },
        { sectionKey: 'c', label: 'Notes', text: 'world' }
      ]
    })
    fixture.detectChanges()
    await fixture.whenStable()
    button('Copy text')?.click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(writeText).toHaveBeenCalledWith('Basics\nhello\n\nNotes\nworld')
    expect(document.querySelector('[role="status"]')?.textContent).toContain(
      'Copied'
    )
  })

  it('falls back to execCommand and reports a failure', async () => {
    writeText.mockRejectedValue(new Error('denied'))
    const exec = jest.fn().mockReturnValue(false)
    Object.assign(document, { execCommand: exec })
    const fixture = await setup()
    void TestBed.inject(UnsavedWorkDialogService).show({
      message: 'm',
      items: [{ sectionKey: 'a', label: 'A', text: 't' }]
    })
    fixture.detectChanges()
    await fixture.whenStable()
    button('Copy text')?.click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(exec).toHaveBeenCalledWith('copy')
    expect(document.querySelector('[role="status"]')?.textContent).toContain(
      'Failed'
    )
  })

  it('Close resolves show(), runs onClose and hides the dialog', async () => {
    const fixture = await setup()
    const dialog = TestBed.inject(UnsavedWorkDialogService)
    const onClose = jest.fn()
    const p = dialog.show({ message: 'm', items: [], onClose })
    fixture.detectChanges()
    await fixture.whenStable()
    button('Close')?.click()
    await p
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(dialog.state()).toBeNull()
  })
})
