import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { TestBed } from '@angular/core/testing'
import { AppComponent } from './app.component'

describe('AppComponent', () => {
  it('renders the router outlet and the two toast hosts', async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideNoopAnimations()]
    }).compileComponents()

    const fixture = TestBed.createComponent(AppComponent)
    await fixture.whenStable()

    const el: HTMLElement = fixture.nativeElement
    expect(el.querySelector('router-outlet')).not.toBeNull()
    expect(el.querySelectorAll('p-toast').length).toBe(2)
  })
})
