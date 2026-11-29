import { formatAxisNumber, formatTooltipValue } from './chart-common'

const LRM = '\u200E'

describe('chart number formatting', () => {
  it('keeps positive numbers unchanged', () => {
    expect(formatAxisNumber(1500)).toBe('1.5K')
    expect(formatTooltipValue(1234.5, { currency: 'EGP' })).toBe('1,234.50 EGP')
  })

  it('puts a left-to-right mark before a negative number (no 200- in RTL)', () => {
    expect(formatAxisNumber(-200)).toBe(`${LRM}-200`)
    expect(formatAxisNumber(-2500)).toBe(`${LRM}-2.5K`)
    expect(formatTooltipValue(-200)).toBe(`${LRM}-200`)
    expect(formatTooltipValue(-200, { currency: 'EGP' })).toBe(
      `${LRM}-200.00 EGP`
    )
  })
})
