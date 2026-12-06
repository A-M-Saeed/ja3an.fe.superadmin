import { Signal, WritableSignal, computed, linkedSignal } from '@angular/core'
import { serialiseFormValue } from '@shared/unsaved-changes/track-form-changes'

/**
 * Signal model of one edit form: the typed `values`, the saved `baseline`
 * and `changed` (serialised comparison, so typing a value back is clean).
 * When `source` changes (the server returned the saved section) an untouched
 * form, or one holding exactly what was saved, takes the new values; a form
 * with other typed text keeps it and only its baseline moves. Lazy: `source`
 * is first read when the model is, so it may read required inputs.
 */
export interface EditFormModel<T> {
  readonly values: WritableSignal<T>
  readonly baseline: Signal<T>
  readonly changed: Signal<boolean>
  patch(partial: Partial<T>): void
  reset(): void
}

export function editFormModel<T extends object>(
  source: () => T,
  /**
   * The value as the server stores it (trimmed text, `25.50` as `25.5`).
   * Values are compared normalised, so a saved form whose typed text only
   * differs in format from the returned section is clean again.
   */
  normalise: (value: T) => T = (v) => v
): EditFormModel<T> {
  const key = (v: T): string => serialiseFormValue(normalise(v))
  const baseline = computed(source)
  const values = linkedSignal<T, T>({
    source: baseline,
    computation: (next, previous) => {
      if (!previous) return next
      const typed = key(previous.value)
      return typed === key(previous.source) || typed === key(next)
        ? next
        : previous.value
    }
  })
  const changed = computed(() => key(values()) !== key(baseline()))
  return {
    values,
    baseline,
    changed,
    patch: (partial) => values.update((v) => ({ ...v, ...partial })),
    reset: () => values.set(baseline())
  }
}
