import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { TestBed } from '@angular/core/testing'
import { AppComponent } from './app.component'

describe('AppComponent', () => {
  it('renders the router outlet, the two toast hosts and the session dialog', async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideNoopAnimations()]
    }).compileComponents()

    const fixture = TestBed.createComponent(AppComponent)
    await fixture.whenStable()

    const el: HTMLElement = fixture.nativeElement
    expect(el.querySelector('router-outlet')).not.toBeNull()
    expect(el.querySelectorAll('p-toast').length).toBe(2)
    expect(el.querySelector('app-session-expired-dialog')).not.toBeNull()
    expect(el.querySelector('app-unsaved-work-dialog')).not.toBeNull()
  })

  it('sets <html lang dir> at startup (Arabic default)', async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideNoopAnimations()]
    }).compileComponents()

    TestBed.createComponent(AppComponent)

    expect(document.documentElement.lang).toBe('ar')
    expect(document.documentElement.dir).toBe('rtl')
  })
})
