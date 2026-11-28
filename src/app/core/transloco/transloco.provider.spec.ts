import { ApplicationInitStatus } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { TRANSLOCO_LOADER, TranslocoService } from '@jsverse/transloco'
import { of } from 'rxjs'
import { STORAGE_KEYS } from '../storage/storage-keys'
import { provideTranslocoConfig } from './transloco.provider'

describe('provideTranslocoConfig app initializer', () => {
  const getTranslation = jest.fn((lang: string) => of({ lang }))
  const loadedLangs = (): string[] => getTranslation.mock.calls.map((c) => c[0])

  async function bootstrap(): Promise<TranslocoService> {
    TestBed.configureTestingModule({
      providers: [
        provideTranslocoConfig(),
        { provide: TRANSLOCO_LOADER, useValue: { getTranslation } }
      ]
    })
    const init = TestBed.inject(ApplicationInitStatus)
    ;(
      init as ApplicationInitStatus & { runInitializers(): void }
    ).runInitializers()
    await init.donePromise
    return TestBed.inject(TranslocoService)
  }

  beforeEach(() => {
    localStorage.clear()
    getTranslation.mockClear()
  })

  it('activates and loads the stored English language, not Arabic', async () => {
    localStorage.setItem(STORAGE_KEYS.lang, 'en')
    const transloco = await bootstrap()
    expect(transloco.getActiveLang()).toBe('en')
    expect(loadedLangs()).toContain('en')
    expect(loadedLangs()).not.toContain('ar')
  })

  it('activates and loads Arabic when nothing is stored', async () => {
    const transloco = await bootstrap()
    expect(transloco.getActiveLang()).toBe('ar')
    expect(loadedLangs()).toContain('ar')
    expect(loadedLangs()).not.toContain('en')
  })
})
