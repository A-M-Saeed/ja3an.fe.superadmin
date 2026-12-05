import { ComponentFixture } from '@angular/core/testing'
import { render, setupComponent, text } from '../restaurants-testing'
import { PlanSectionComponent } from './plan-section.component'

describe('PlanSectionComponent', () => {
  let fixture: ComponentFixture<PlanSectionComponent>
  const el = (): HTMLElement => fixture.nativeElement

  beforeEach(async () => {
    fixture = await setupComponent(PlanSectionComponent)
  })

  it('shows the product name and a Paid text label', async () => {
    await render(fixture, {
      plan: { productNameAr: 'جعان', productNameEn: 'Ja3an', isPaid: true },
      readOnlyReason: 'The current plan is read-only.'
    })
    const t = text(el())
    expect(t).toContain('Current plan')
    expect(t).toContain('Plan name Ja3an')
    expect(t).toContain('Plan Paid')
    expect(t).toContain('The current plan is read-only.')
  })

  it('shows a dash for a plan whose product names are null', async () => {
    await render(fixture, {
      plan: { productNameAr: null, productNameEn: null, isPaid: true }
    })
    const t = text(el())
    expect(t).toContain('Plan name —')
    expect(t).toContain('Plan Paid')
  })

  it('shows Free without a plan name when there is no plan', async () => {
    await render(fixture, { plan: null })
    const t = text(el())
    expect(t).toContain('Plan Free')
    expect(t).not.toContain('Plan name')
    expect(t).toContain('There is no current plan')
  })

  it('has no editing control', async () => {
    await render(fixture, { plan: null })
    expect(el().querySelector('input, button')).toBeNull()
  })
})
