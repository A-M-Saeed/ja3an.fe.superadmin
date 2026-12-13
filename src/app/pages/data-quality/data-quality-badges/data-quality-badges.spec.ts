import { ComponentFixture, TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import ar from '../../../../assets/i18n/ar.json'
import en from '../../../../assets/i18n/en.json'
import { DataQualityEntityChipComponent } from './data-quality-entity-chip.component'
import { DataQualitySeverityBadgeComponent } from './data-quality-severity-badge.component'

function setup(): void {
  TestBed.configureTestingModule({
    imports: [
      DataQualityEntityChipComponent,
      DataQualitySeverityBadgeComponent,
      TranslocoTestingModule.forRoot({
        langs: { en, ar },
        translocoConfig: { availableLangs: ['en', 'ar'], defaultLang: 'en' }
      })
    ]
  })
}

describe('DataQualityEntityChipComponent', () => {
  let fixture: ComponentFixture<DataQualityEntityChipComponent>
  const textOf = async (entity: string): Promise<string> => {
    fixture = TestBed.createComponent(DataQualityEntityChipComponent)
    fixture.componentRef.setInput('entity', entity)
    await fixture.whenStable()
    fixture.detectChanges()
    return (fixture.nativeElement.textContent ?? '').trim()
  }

  beforeEach(setup)

  it.each([
    ['payment', 'Payment'],
    ['session', 'Payment session'],
    ['addonPurchase', 'Add-on purchase'],
    ['webhookEvent', 'Billing notification'],
    ['scheduledChange', 'Scheduled change'],
    ['cancellation', 'Cancellation']
  ])('shows the %s type as text', async (entity, label) => {
    expect(await textOf(entity)).toBe(label)
  })

  it('shows a neutral label for an unknown entity', async () => {
    expect(await textOf('somethingNew')).toBe('Other')
  })
})

describe('DataQualitySeverityBadgeComponent', () => {
  beforeEach(setup)

  it('shows a warning with icon and text, as cancellationStuck uses', async () => {
    const fixture = TestBed.createComponent(DataQualitySeverityBadgeComponent)
    fixture.componentRef.setInput('state', 'warning')
    await fixture.whenStable()
    fixture.detectChanges()
    const el: HTMLElement = fixture.nativeElement
    expect(el.textContent).toContain('Warning')
    expect(el.querySelector('.dq-sev--warning')).not.toBeNull()
    expect(el.querySelector('i.pi-exclamation-triangle')).not.toBeNull()
  })
})
