import { TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { NotFoundComponent } from './not-found.component'

describe('NotFoundComponent', () => {
  it('renders the translated not-found message', async () => {
    await TestBed.configureTestingModule({
      imports: [
        NotFoundComponent,
        TranslocoTestingModule.forRoot({
          langs: { en: { COMMON: { notFound: 'Page not found' } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' }
        })
      ]
    }).compileComponents()

    const fixture = TestBed.createComponent(NotFoundComponent)
    await fixture.whenStable()

    expect(fixture.nativeElement.querySelector('h1').textContent).toContain(
      'Page not found'
    )
  })
})
