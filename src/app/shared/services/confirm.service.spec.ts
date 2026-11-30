import { TestBed } from '@angular/core/testing'
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco'
import { firstValueFrom } from 'rxjs'
import { ConfirmationService, type Confirmation } from 'primeng/api'
import { ConfirmService } from './confirm.service'

describe('ConfirmService', () => {
  let last: Confirmation
  const confirm = jest.fn((c: Confirmation) => {
    last = c
    return undefined
  })

  beforeEach(async () => {
    confirm.mockClear()
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              COMMON: { confirm: 'Confirm', cancel: 'Cancel' },
              X: { msg: 'Delete {{name}}?' }
            },
            ar: {}
          },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [{ provide: ConfirmationService, useValue: { confirm } }]
    })
    await firstValueFrom(TestBed.inject(TranslocoService).load('en'))
  })

  it('resolves true on accept', async () => {
    const p = TestBed.inject(ConfirmService).confirm({ message: 'Sure?' })
    last.accept?.()
    await expect(p).resolves.toBe(true)
  })

  it('resolves false on reject, only once', async () => {
    const service = TestBed.inject(ConfirmService)
    const a = service.confirm({ message: 'Sure?' })
    last.reject?.()
    last.accept?.()
    await expect(a).resolves.toBe(false)
  })

  it('uses default and custom texts, translating keys with params', () => {
    const service = TestBed.inject(ConfirmService)
    void service.confirm({ message: 'X.msg', params: { name: 'A' } })
    expect(last).toMatchObject({
      header: 'Confirm',
      message: 'Delete A?',
      acceptLabel: 'Confirm',
      rejectLabel: 'Cancel',
      defaultFocus: 'reject'
    })
    void service.confirm({
      header: 'Plain header',
      message: 'Plain',
      acceptLabel: 'Go',
      rejectLabel: 'No',
      focus: 'accept',
      danger: true
    })
    expect(last).toMatchObject({
      header: 'Plain header',
      acceptLabel: 'Go',
      rejectLabel: 'No',
      defaultFocus: 'accept',
      acceptButtonStyleClass: 'p-button-danger'
    })
  })

  it('resolves an open request to false when a new one arrives', async () => {
    const service = TestBed.inject(ConfirmService)
    const first = service.confirm({ message: 'one' })
    void service.confirm({ message: 'two' })
    await expect(first).resolves.toBe(false)
  })
})
