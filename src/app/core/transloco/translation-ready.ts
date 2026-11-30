import { Signal, inject } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { TranslocoService } from '@jsverse/transloco'
import { filter, map, merge } from 'rxjs'

/**
 * Changes whenever the active language changes or a language file finishes
 * loading. Read it inside a computed or a pipe so the result is recomputed
 * once the text of the new language is really there.
 */
export function injectTranslationTick(): Signal<string> {
  const transloco = inject(TranslocoService)
  return toSignal(
    merge(
      transloco.langChanges$,
      transloco.events$.pipe(
        filter((e) => e.type === 'translationLoadSuccess'),
        map((e) => e.payload.langName)
      )
    ).pipe(map((lang, i) => `${lang}:${i}`)),
    { initialValue: `${transloco.getActiveLang()}:init` }
  )
}

/**
 * The text of `key` in the active language, or `null` while that language file
 * is not loaded yet. Unlike `translate`, never logs a
 * "Missing translation" warning during the gap between switching the language
 * and its file arriving.
 */
export function translateIfLoaded(
  transloco: TranslocoService,
  key: string,
  params?: Record<string, unknown>
): string | null {
  const dictionary = transloco.getTranslation(transloco.getActiveLang())
  if (!dictionary || Object.keys(dictionary).length === 0) return null
  const text: unknown = transloco.translate(key, params)
  return typeof text === 'string' && text !== '' && text !== key ? text : null
}
