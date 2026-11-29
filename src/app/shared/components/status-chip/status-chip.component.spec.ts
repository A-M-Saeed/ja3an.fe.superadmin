import { ComponentFixture, TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { StatusChipComponent, SupportStatus } from './status-chip.component'

describe('StatusChipComponent', () => {
  let fixture: ComponentFixture<StatusChipComponent>

  async function chip(status: SupportStatus, urgent = false): Promise<Element> {
    fixture.componentRef.setInput('status', status)
    fixture.componentRef.setInput('urgent', urgent)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    return (fixture.nativeElement as HTMLElement).querySelector('.chip')!
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        StatusChipComponent,
        TranslocoTestingModule.forRoot({
          langs: { en, ar },
          translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
        })
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(StatusChipComponent)
  })

  const cases: [SupportStatus, boolean, string, string][] = [
    ['New', false, 'New', 'gray'],
    ['New', true, 'Expiring soon', 'red'],
    ['InProgress', false, 'In progress', 'yellow'],
    ['InProgress', true, 'Expiring soon', 'red'],
    ['Done', false, 'Done', 'green'],
    ['Done', true, 'Done', 'green'],
    ['Expired', false, 'Expired', 'expired'],
    ['Expired', true, 'Expired', 'expired']
  ]

  it.each(cases)(
    '%s urgent=%s shows the text label "%s" in %s',
    async (status, urgent, label, tone) => {
      const el = await chip(status, urgent)
      expect(el.textContent?.trim()).toBe(label)
      expect(el.classList.contains(`chip--${tone}`)).toBe(true)
    }
  )

  it('never shows Done as urgent', async () => {
    const el = await chip('Done', true)
    expect(el.classList.contains('chip--red')).toBe(false)
    expect(el.textContent).not.toContain('Expiring soon')
  })
})
