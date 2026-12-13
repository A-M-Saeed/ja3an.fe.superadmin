import { firstValueFrom } from 'rxjs'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco'
import { PrimeNG } from 'primeng/config'
import { Paginator } from 'primeng/paginator'
import { PRIME_LOCALES, applyPrimeLocale } from '@core/transloco/primeng-locale'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { PAGE_SIZES, PaginatorComponent } from './paginator.component'

describe('PaginatorComponent', () => {
  let fixture: ComponentFixture<PaginatorComponent>
  const bar = (): Paginator =>
    fixture.debugElement.query(By.directive(Paginator)).componentInstance
  const el = (): HTMLElement => fixture.nativeElement

  async function settle(): Promise<void> {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        PaginatorComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [provideNoopAnimations()]
    }).compileComponents()
    fixture = TestBed.createComponent(PaginatorComponent)
    fixture.componentRef.setInput('totalCount', 95)
    await settle()
  })

  it('offers 10, 20 and 50 with 20 the default', () => {
    expect(PAGE_SIZES).toEqual([10, 20, 50])
    expect(bar().rowsPerPageOptions).toEqual([10, 20, 50])
    expect(fixture.componentInstance.pageSize()).toBe(20)
    expect(fixture.componentInstance.pageNumber()).toBe(1)
  })

  it('offers the page sizes given in pageSizeOptions', async () => {
    fixture.componentRef.setInput('pageSizeOptions', [10, 25, 50])
    await settle()
    expect(bar().rowsPerPageOptions).toEqual([10, 25, 50])
  })

  it('maps the 1-based page to PrimeNG first', async () => {
    fixture.componentInstance.pageNumber.set(3)
    await settle()
    expect(bar().first).toBe(40)
    expect(bar().rows).toBe(20)
  })

  it('a page change updates pageNumber as 1-based', () => {
    bar().onPageChange.emit({ first: 20, rows: 20, page: 1, pageCount: 5 })
    expect(fixture.componentInstance.pageNumber()).toBe(2)
  })

  it('a page-size change updates pageSize and resets to page 1', () => {
    fixture.componentInstance.pageNumber.set(3)
    bar().onPageChange.emit({ first: 0, rows: 50, page: 0, pageCount: 2 })
    expect(fixture.componentInstance.pageSize()).toBe(50)
    expect(fixture.componentInstance.pageNumber()).toBe(1)
  })

  it('a size change never derives the page from the old first (page 6 at 50 to size 10)', () => {
    const c = fixture.componentInstance
    c.pageSize.set(50)
    c.pageNumber.set(6)
    const pages: number[] = []
    c.pageNumber.subscribe((p) => pages.push(p))
    bar().onPageChange.emit({ first: 250, rows: 10, page: 25, pageCount: 30 })
    expect(c.pageSize()).toBe(10)
    expect(c.pageNumber()).toBe(1)
    expect(pages).toEqual([1])
  })

  it('shows a Latin-digit range summary', async () => {
    fixture.componentInstance.pageNumber.set(5)
    await settle()
    expect(el().querySelector('.pg__summary')?.textContent).toContain('81')
    expect(el().querySelector('.pg__summary')?.textContent).toContain('95')
  })

  it('isolates the numeric range so Arabic keeps 1-20 من 300 in order', async () => {
    const translocoService = TestBed.inject(TranslocoService)
    translocoService.setActiveLang('ar')
    await firstValueFrom(translocoService.load('ar'))
    fixture = TestBed.createComponent(PaginatorComponent)
    fixture.componentRef.setInput('totalCount', 300)
    await settle()
    const summary = el().querySelector('.pg__summary')!
    expect(summary.getAttribute('dir')).toBeNull()
    expect(summary.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      '\u20661-20\u2069 من \u2066300\u2069'
    )
  })

  it('uses rangeStart and rangeEnd for the summary when both are set', async () => {
    fixture.componentRef.setInput('totalCount', 57)
    fixture.componentRef.setInput('rangeStart', 1)
    fixture.componentRef.setInput('rangeEnd', 7)
    await settle()
    expect(
      el().querySelector('.pg__summary')?.textContent?.replace(/\s+/g, ' ')
    ).toContain('⁦1-7⁩')
    fixture.componentRef.setInput('rangeStart', 8)
    fixture.componentRef.setInput('rangeEnd', 57)
    await settle()
    expect(el().querySelector('.pg__summary')?.textContent).toContain('8-57')
  })

  it('shows the page-size selector by default and hides it with showPageSizes=false', async () => {
    expect(el().querySelector('p-select, .p-select')).not.toBeNull()
    fixture.componentRef.setInput('showPageSizes', false)
    await settle()
    expect(el().querySelector('p-select, .p-select')).toBeNull()
  })

  it('renders without error when totalCount is 0', async () => {
    fixture.componentRef.setInput('totalCount', 0)
    await settle()
    expect(el().querySelector('nav')?.getAttribute('aria-label')).toBeTruthy()
    expect(el().querySelector('.pg__summary')?.textContent).toContain('0')
    expect(bar().totalRecords).toBe(0)
  })

  it('re-labels the buttons after a runtime locale switch, keeping the page', async () => {
    const primeng = TestBed.inject(PrimeNG)
    applyPrimeLocale(primeng, 'en')
    fixture.componentInstance.pageNumber.set(3)
    await settle()
    const label = (cls: string): string | null =>
      el().querySelector(`.${cls}`)?.getAttribute('aria-label') ?? null
    expect(label('p-paginator-next')).toBe(PRIME_LOCALES.en.aria?.nextPageLabel)
    applyPrimeLocale(primeng, 'ar')
    await settle()
    expect(label('p-paginator-next')).toBe(PRIME_LOCALES.ar.aria?.nextPageLabel)
    expect(label('p-paginator-prev')).toBe(PRIME_LOCALES.ar.aria?.prevPageLabel)
    expect(fixture.componentInstance.pageNumber()).toBe(3)
    expect(bar().first).toBe(40)
  })
})
