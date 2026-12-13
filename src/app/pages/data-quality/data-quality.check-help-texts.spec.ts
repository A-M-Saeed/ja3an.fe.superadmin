import ar from '../../../assets/i18n/ar.json'
import en from '../../../assets/i18n/en.json'
import { DATA_QUALITY_CODES } from './data-quality-api.types'

const REMOVED = ['taxRateNot14', 'nonEgpOrEmptyCurrency']
const INFO_KEYS = ['what', 'measures', 'why', 'action']

type Checks = Record<
  string,
  { tip?: string; info?: Record<string, string> } | undefined
>

describe('data quality check help texts', () => {
  const codes = DATA_QUALITY_CODES.filter((c) => !REMOVED.includes(c))

  it('covers the nine visible checks and taxMismatch', () => {
    expect([...codes].sort()).toEqual(
      [
        'taxMismatch',
        'restaurantMissing',
        'paidWithoutPaidAt',
        'duplicateInvoiceRows',
        'pendingTooLong',
        'addonPurchaseStuck',
        'paidSessionWithoutPayment',
        'webhookEventFailed',
        'scheduledChangeNotApplied',
        'cancellationStuck'
      ].sort()
    )
  })

  describe.each([
    ['en', en],
    ['ar', ar]
  ])('%s', (_lang, dict) => {
    const checks = (dict as unknown as { DATA_QUALITY: { checks: Checks } })
      .DATA_QUALITY.checks

    it.each(codes)('%s has a tip and all info texts', (code) => {
      const entry = checks[code]
      expect(entry?.tip?.trim()).toBeTruthy()
      for (const key of INFO_KEYS) {
        expect(entry?.info?.[key]?.trim()).toBeTruthy()
      }
    })
  })
})
