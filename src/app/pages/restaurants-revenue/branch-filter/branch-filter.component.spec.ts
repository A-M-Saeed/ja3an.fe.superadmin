import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco'
import { MultiSelect } from 'primeng/multiselect'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { BranchFilterComponent } from './branch-filter.component'

interface Internals {
  items(): { id: string; label: string }[]
}

describe('BranchFilterComponent', () => {
  let fixture: ComponentFixture<BranchFilterComponent>

  async function settle(): Promise<void> {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  const select = (): MultiSelect =>
    fixture.debugElement.query(By.directive(MultiSelect))
      .componentInstance as MultiSelect

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        BranchFilterComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ],
      providers: [provideNoopAnimations()]
    }).compileComponents()
    fixture = TestBed.createComponent(BranchFilterComponent)
    fixture.componentRef.setInput('branches', [
      { id: 'b1', nameAr: 'الفرع الأول', nameEn: 'First' },
      { id: 'b2', nameAr: 'الفرع الثاني', nameEn: 'Second' }
    ])
    await settle()
  })

  it('lists the branches it is given', () => {
    expect(select().options).toHaveLength(2)
    expect(select().placeholder()).toBe(en.RESTAURANTS_REVENUE.branchFilter)
  })

  it('attaches its overlay to the body so it floats over the page', () => {
    expect(select().appendTo()).toBe('body')
  })

  it('writes the picked ids to the model and reflects the model', async () => {
    fixture.debugElement
      .query(By.directive(MultiSelect))
      .triggerEventHandler('ngModelChange', ['b2'])
    expect(fixture.componentInstance.selectedIds()).toEqual(['b2'])
    fixture.componentRef.setInput('selectedIds', ['b1'])
    await settle()
    expect(select().modelValue()).toEqual(['b1'])
  })

  it('shows names in the active language', async () => {
    const items = (): string[] =>
      (fixture.componentInstance as unknown as Internals)
        .items()
        .map((i) => i.label)
    expect(items()).toEqual(['First', 'Second'])
    TestBed.inject(TranslocoService).setActiveLang('ar')
    await settle()
    expect(items()).toEqual(['الفرع الأول', 'الفرع الثاني'])
  })
})
