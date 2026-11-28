import { TestBed } from '@angular/core/testing'
import { ShellComponent } from './shell.component'
import { LoadingService } from '@core/http/loading.service'
import { signal } from '@angular/core'

describe('ShellComponent skip link', () => {
  it('focuses the main region in-page instead of navigating', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: LoadingService, useValue: { isLoading: signal(false) } }
      ]
    })
    const shell = TestBed.runInInjectionContext(() => new ShellComponent())
    const main = document.createElement('main')
    main.id = 'sa-main'
    main.tabIndex = -1
    document.body.appendChild(main)
    const event = new Event('click', { cancelable: true })
    ;(shell as unknown as { skipToContent(e: Event): void }).skipToContent(
      event
    )
    expect(event.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(main)
    main.remove()
  })
})
