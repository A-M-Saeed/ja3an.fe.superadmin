import { TranslocoService } from '@jsverse/transloco'

/** A dotted translation key (`ERRORS.Network`), not a sentence. */
const KEY_PATTERN = /^[A-Za-z][\w-]*(\.[\w-]+)+$/

/**
 * Translates a toast's text and never lets an untranslated dotted key reach
 * the screen (callers build keys from backend text). Plain text that is not a
 * key passes unchanged; an untranslated key gives an empty string.
 */
export function toastText(transloco: TranslocoService, text: string): string {
  if (!text) return ''
  const translated: unknown = transloco.translate(text)
  if (typeof translated === 'string' && translated && translated !== text) {
    return translated
  }
  return KEY_PATTERN.test(text) ? '' : text
}
