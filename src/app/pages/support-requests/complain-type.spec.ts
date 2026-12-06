import { complainTypeKey } from './complain-type'

describe('complainTypeKey', () => {
  it.each(['suggestion', 'complaint', 'support'])('maps %s', (v) => {
    expect(complainTypeKey(v)).toBe(`SUPPORT.complainType.${v}`)
  })

  it.each([['weird'], [''], [null], [undefined]])(
    'gives the neutral label for %p',
    (v) => {
      expect(complainTypeKey(v)).toBe('SUPPORT.complainType.unknown')
    }
  )
})
