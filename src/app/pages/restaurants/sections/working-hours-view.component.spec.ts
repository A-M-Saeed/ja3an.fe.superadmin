import { ComponentFixture } from '@angular/core/testing'
import type { WorkDay } from '../restaurant-details.types'
import { render, setupComponent, text } from '../restaurants-testing'
import { WorkingHoursViewComponent } from './working-hours-view.component'

const schedule: WorkDay[] = [
  { day: 'SAT', from: '09:00', to: '17:00', is24Hours: false },
  { day: 'SUN', from: null, to: null, is24Hours: true },
  { day: 'MON', from: null, to: null, is24Hours: false },
  { day: 'TUE', from: '18:00', to: '02:00', is24Hours: false },
  { day: 'WED', from: '08:30', to: '12:00', is24Hours: false },
  { day: 'THU', from: '08:30', to: '12:00', is24Hours: false },
  { day: 'FRI', from: '08:30', to: '12:00', is24Hours: false }
]

describe('WorkingHoursViewComponent', () => {
  let fixture: ComponentFixture<WorkingHoursViewComponent>
  const rows = (): string[] =>
    Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.hours__row')
    ).map((r) => text(r as HTMLElement))

  beforeEach(async () => {
    fixture = await setupComponent(WorkingHoursViewComponent)
  })

  it('renders seven rows Saturday to Friday', async () => {
    await render(fixture, { schedule })
    const r = rows()
    expect(r).toHaveLength(7)
    expect(r[0]).toContain('Saturday')
    expect(r[6]).toContain('Friday')
  })

  it('shows hours, 24 hours, closed and overnight rows in Latin digits', async () => {
    await render(fixture, { schedule })
    const r = rows()
    expect(r[0]).toBe('Saturday 09:00 - 17:00')
    expect(r[1]).toBe('Sunday 24 hours')
    expect(r[2]).toBe('Monday Closed')
    expect(r[3]).toBe('Tuesday 18:00 - 02:00 Ends the next day')
  })

  it('shows every day as closed without a schedule', async () => {
    await render(fixture, { schedule: null })
    expect(rows().every((r) => r.endsWith('Closed'))).toBe(true)
  })

  it('renders no editing control', async () => {
    await render(fixture, { schedule })
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('input, button')
    ).toBeNull()
  })
})
