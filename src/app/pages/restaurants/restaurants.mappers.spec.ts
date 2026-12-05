import { WORK_DAY_CODES, WorkDay } from './restaurant-details.types'
import {
  branchDisplayName,
  deliveryFeeShown,
  deviceActiveState,
  localizedName,
  localizedNameOrDash,
  planState,
  toWorkingHoursRow,
  toWorkingHoursRows
} from './restaurants.mappers'

const day = (over: Partial<WorkDay>): WorkDay => ({
  day: 'SAT',
  from: '10:00',
  to: '23:00',
  is24Hours: false,
  ...over
})

describe('restaurants mappers', () => {
  describe('working hours', () => {
    it('shows hours for a normal day', () => {
      expect(toWorkingHoursRow(day({}))).toEqual({
        day: 'SAT',
        kind: 'hours',
        from: '10:00',
        to: '23:00'
      })
    })

    it('shows 24 hours and drops the times', () => {
      const row = toWorkingHoursRow(
        day({ day: 'TUE', from: null, to: null, is24Hours: true })
      )
      expect(row).toEqual({
        day: 'TUE',
        kind: 'twentyFourHours',
        from: null,
        to: null
      })
    })

    it('shows closed when from and to are both null', () => {
      expect(
        toWorkingHoursRow(day({ day: 'FRI', from: null, to: null })).kind
      ).toBe('closed')
    })

    it('marks overnight when from is later than to', () => {
      const row = toWorkingHoursRow(day({ day: 'MON', to: '02:00' }))
      expect(row.kind).toBe('overnight')
      expect(row.from).toBe('10:00')
      expect(row.to).toBe('02:00')
    })

    it('does not call equal times overnight', () => {
      expect(toWorkingHoursRow(day({ from: '10:00', to: '10:00' })).kind).toBe(
        'hours'
      )
    })

    it('always returns seven rows in SAT..FRI order, filling gaps as closed', () => {
      const rows = toWorkingHoursRows([
        day({ day: 'MON' }),
        day({ day: 'SAT', is24Hours: true, from: null, to: null })
      ])
      expect(rows.map((r) => r.day)).toEqual([...WORK_DAY_CODES])
      expect(rows[0].kind).toBe('twentyFourHours')
      expect(rows[2].kind).toBe('hours')
      expect(rows[1].kind).toBe('closed')
      expect(toWorkingHoursRows(null)).toHaveLength(7)
    })
  })

  describe('localized names', () => {
    it('uses the active language first', () => {
      expect(localizedName('مطعم', 'Place', 'ar')).toBe('مطعم')
      expect(localizedName('مطعم', 'Place', 'en')).toBe('Place')
    })

    it('falls back to the other language when one is missing', () => {
      expect(localizedName(null, 'Place', 'ar')).toBe('Place')
      expect(localizedName('مطعم', undefined, 'en')).toBe('مطعم')
      expect(localizedName(null, null, 'en', '-')).toBe('-')
    })

    it('names a branch the same way', () => {
      expect(branchDisplayName({ nameAr: 'فرع', name: 'Branch' }, 'en')).toBe(
        'Branch'
      )
      expect(branchDisplayName({ nameAr: '', name: 'Branch' }, 'ar')).toBe(
        'Branch'
      )
    })

    it('handles null names and shows a dash where asked', () => {
      expect(branchDisplayName({ nameAr: null, name: null }, 'en')).toBe('')
      expect(branchDisplayName({ nameAr: null, name: 'B' }, 'ar')).toBe('B')
      expect(localizedNameOrDash(null, null, 'ar')).toBe('—')
      expect(localizedNameOrDash(' ', '', 'en')).toBe('—')
      expect(localizedNameOrDash('س', null, 'en')).toBe('س')
    })
  })

  describe('delivery fee', () => {
    it('is 0 when the fee is off, even with a stored amount', () => {
      expect(
        deliveryFeeShown({
          enableDeliveryAmountService: false,
          deliveryServiceAmount: 20
        })
      ).toBe(0)
    })

    it('is the stored amount when the fee is on', () => {
      expect(
        deliveryFeeShown({
          enableDeliveryAmountService: true,
          deliveryServiceAmount: 20
        })
      ).toBe(20)
    })
  })

  it('shows the derived device active state', () => {
    expect(deviceActiveState({ isActive: true })).toBe('active')
    expect(deviceActiveState({ isActive: false })).toBe('inactive')
  })

  it('shows no plan as free', () => {
    expect(planState(null)).toBe('free')
    expect(planState(undefined)).toBe('free')
    expect(planState({ isPaid: false })).toBe('free')
    expect(planState({ isPaid: true })).toBe('paid')
  })
})
