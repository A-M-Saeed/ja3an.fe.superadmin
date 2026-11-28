import { TestBed } from '@angular/core/testing'
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco'
import { firstValueFrom } from 'rxjs'
import { MessageService } from 'primeng/api'
import { LanguageService } from '@core/transloco/language.service'
import { ToasterService } from './toaster.service'

describe('ToasterService', () => {
  const add = jest.fn()
  const lang = jest.fn(() => 'ar')

  beforeEach(async () => {
    add.mockClear()
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: {
            en: { ERRORS: { Network: 'Offline' } },
            ar: { ERRORS: { Network: 'Offline' } }
          },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [
        { provide: MessageService, useValue: { add, clear: jest.fn() } },
        { provide: LanguageService, useValue: { lang } }
      ]
    })
    await firstValueFrom(TestBed.inject(TranslocoService).load('en'))
  })

  it('uses toast-left in Arabic and toast-right otherwise, life 3 s', () => {
    const toaster = TestBed.inject(ToasterService)
    toaster.error('ERRORS.Network')
    lang.mockReturnValue('en')
    toaster.success('Saved')
    expect(add.mock.calls[0][0]).toMatchObject({
      severity: 'error',
      detail: 'Offline',
      key: 'toast-left',
      life: 3000
    })
    expect(add.mock.calls[1][0]).toMatchObject({
      severity: 'success',
      detail: 'Saved',
      key: 'toast-right'
    })
    lang.mockReturnValue('ar')
  })

  it('never shows an untranslated dotted key', () => {
    const toaster = TestBed.inject(ToasterService)
    toaster.error('ERRORS.Nope.Missing')
    expect(add).not.toHaveBeenCalled()
  })
})
