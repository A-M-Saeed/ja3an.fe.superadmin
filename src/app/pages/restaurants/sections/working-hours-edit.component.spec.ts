import { ComponentFixture } from '@angular/core/testing'
import { makeBranch } from '../restaurants-testing'
import type { WorkDay } from '../restaurant-details.types'
import {
  buttonByText,
  makeFakeEdit,
  settle,
  setupForm,
  typeInto
} from './edit-form-testing'
import {
  WorkingHoursEditComponent,
  toLatinDigits,
  validateHoursRow
} from './working-hours-edit.component'

const SCHEDULE: WorkDay[] = [
  { day: 'SAT', is24Hours: false, from: '09:00', to: '23:00' },
  { day: 'SUN', is24Hours: true, from: null, to: null }
]

describe('WorkingHoursEditComponent', () => {
  const api = { updateWorkingHours: jest.fn() }
  let edit: ReturnType<typeof makeFakeEdit>
  let fixture: ComponentFixture<WorkingHoursEditComponent>
  const el = (): HTMLElement => fixture.nativeElement
  const time = (day: string, which: 'from' | 'to'): HTMLInputElement =>
    el().querySelector<HTMLInputElement>(`#wh-b1-${day}-${which}`)!
  const check = (day: string): HTMLInputElement =>
    el().querySelector<HTMLInputElement>(`#wh-b1-${day}-24`)!
  const save = (): HTMLButtonElement => buttonByText(el(), 'Save')

  beforeEach(async () => {
    jest.clearAllMocks()
    edit = makeFakeEdit(api)
    fixture = await setupForm(WorkingHoursEditComponent, edit, {
      branch: makeBranch({ workSchedule: SCHEDULE })
    })
  })

  it('renders exactly seven rows Saturday to Friday, prefilled', () => {
    const days = Array.from(el().querySelectorAll('.days__day')).map(
      (d) => d.textContent
    )
    expect(days).toEqual([
      'Saturday',
      'Sunday',
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday'
    ])
    expect(time('SAT', 'from').value).toBe('09:00')
    expect(time('SAT', 'to').value).toBe('23:00')
    expect(check('SUN').checked).toBe(true)
    expect(time('MON', 'from').value).toBe('')
  })

  it('blocks one time only', async () => {
    await typeInto(fixture, time('MON', 'from'), '09:00')
    expect(el().textContent).toContain('Enter both times or neither.')
    expect(save().disabled).toBe(true)
  })

  it('blocks equal times', async () => {
    await typeInto(fixture, time('MON', 'from'), '09:00')
    await typeInto(fixture, time('MON', 'to'), '09:00')
    expect(el().textContent).toContain('cannot be the same')
    expect(save().disabled).toBe(true)
  })

  it('blocks times on a 24-hour row', async () => {
    await typeInto(fixture, time('SUN', 'from'), '08:00')
    await typeInto(fixture, time('SUN', 'to'), '10:00')
    expect(el().textContent).toContain('A 24-hour day has no opening')
    expect(save().disabled).toBe(true)
  })

  it('blocks a time that is not HH:mm', async () => {
    await typeInto(fixture, time('MON', 'from'), '9am')
    await typeInto(fixture, time('MON', 'to'), '10:00')
    expect(el().textContent).toContain('HH:mm')
    expect(save().disabled).toBe(true)
  })

  it('allows overnight hours and labels them', async () => {
    await typeInto(fixture, time('MON', 'from'), '18:00')
    await typeInto(fixture, time('MON', 'to'), '02:00')
    expect(el().textContent).toContain('Ends the next day')
    expect(save().disabled).toBe(false)
  })

  it('saves all seven days in order, closed days with no times', async () => {
    await typeInto(fixture, time('MON', 'from'), '18:00')
    await typeInto(fixture, time('MON', 'to'), '02:00')
    save().click()
    await settle(fixture)
    expect(edit.save).toHaveBeenCalledWith(
      'branch:b1:hours',
      'branch',
      expect.any(Function)
    )
    const body = api.updateWorkingHours.mock.calls[0][2]
    expect(body.days.map((d: { day: string }) => d.day)).toEqual([
      'SAT',
      'SUN',
      'MON',
      'TUE',
      'WED',
      'THU',
      'FRI'
    ])
    expect(body.days[0]).toEqual({
      day: 'SAT',
      is24Hours: false,
      from: '09:00',
      to: '23:00'
    })
    expect(body.days[1]).toEqual({
      day: 'SUN',
      is24Hours: true,
      from: null,
      to: null
    })
    expect(body.days[2]).toEqual({
      day: 'MON',
      is24Hours: false,
      from: '18:00',
      to: '02:00'
    })
    expect(body.days[3]).toEqual({
      day: 'TUE',
      is24Hours: false,
      from: null,
      to: null
    })
  })

  it('converts Arabic-Indic digits to Latin digits', async () => {
    expect(toLatinDigits('٠٩:٣٠')).toBe('09:30')
    await typeInto(fixture, time('MON', 'from'), '٠٩:٣٠')
    expect(time('MON', 'from').value).toBe('09:30')
  })

  it('is clean again when the saved schedule equals the trimmed times', async () => {
    await typeInto(fixture, time('MON', 'from'), '08:00 ')
    await typeInto(fixture, time('MON', 'to'), '16:00')
    expect(save().disabled).toBe(false)
    fixture.componentRef.setInput(
      'branch',
      makeBranch({
        workSchedule: [
          ...SCHEDULE,
          { day: 'MON', is24Hours: false, from: '08:00', to: '16:00' }
        ]
      })
    )
    await settle(fixture)
    expect(save().disabled).toBe(true)
  })

  it('links a row error to its inputs (aria-describedby)', async () => {
    await typeInto(fixture, time('MON', 'from'), '08:00')
    expect(time('MON', 'from').getAttribute('aria-describedby')).toBe(
      'wh-b1-MON-err'
    )
    expect(el().querySelector('#wh-b1-MON-err')).not.toBeNull()
  })
})

describe('validateHoursRow', () => {
  const row = (over: object) => ({
    day: 'MON' as const,
    is24Hours: false,
    from: '',
    to: '',
    ...over
  })
  it('accepts closed, a normal day, overnight and 24 hours', () => {
    expect(validateHoursRow(row({}))).toBeNull()
    expect(validateHoursRow(row({ from: '09:00', to: '17:00' }))).toBeNull()
    expect(validateHoursRow(row({ from: '22:00', to: '03:00' }))).toBeNull()
    expect(validateHoursRow(row({ is24Hours: true }))).toBeNull()
  })
  it('rejects the invalid shapes', () => {
    expect(validateHoursRow(row({ from: '09:00' }))).toBe('oneTime')
    expect(validateHoursRow(row({ from: '09:00', to: '09:00' }))).toBe(
      'equalTimes'
    )
    expect(
      validateHoursRow(row({ is24Hours: true, from: '09:00', to: '10:00' }))
    ).toBe('timesOn24h')
    expect(validateHoursRow(row({ from: '25:00', to: '10:00' }))).toBe(
      'invalidTime'
    )
  })
})
