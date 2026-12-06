import { TranslocoService } from '@jsverse/transloco'

/**
 * The i18n key of an error code: `ERRORS.<code>` when it has text, else
 * `ERRORS.Unknown`. Never a raw dotted code on screen.
 */
export function resolveErrorKey(
  transloco: TranslocoService,
  code: string | null | undefined
): string {
  if (code) {
    const key = `ERRORS.${code}`
    const text: unknown = transloco.translate(key)
    if (typeof text === 'string' && text !== '' && text !== key) return key
  }
  return 'ERRORS.Unknown'
}
