const ISO_CODE = /^[A-Z]{3}$/

/**
 * Trims and upper-cases a currency code. Valid only as `^[A-Z]{3}$`;
 * otherwise the raw input is kept (shown as the label).
 */
export function normalizeCurrency(code: string | null | undefined): string {
  const raw = code ?? ''
  const upper = raw.trim().toUpperCase()
  return ISO_CODE.test(upper) ? upper : raw
}

export function isValidCurrency(code: string | null | undefined): boolean {
  return ISO_CODE.test((code ?? '').trim().toUpperCase())
}
