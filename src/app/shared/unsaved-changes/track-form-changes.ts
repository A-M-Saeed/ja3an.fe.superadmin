import { DestroyRef, Signal, computed, inject, signal } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import type { AbstractControl } from '@angular/forms'

export interface FormChangeTracker {
  /** True while the serialised value differs from the baseline. */
  readonly changed: Signal<boolean>
  /** Serialised current value. */
  current(): string
  /** Serialised baseline (the last saved or initial value). */
  baseline(): string
  /** Takes the current value (or the given one) as the new baseline. */
  markClean(value?: unknown): void
}

/** Stable text of a form value: sorted keys, dates as ISO, undefined as null. */
export function serialiseFormValue(value: unknown): string {
  return JSON.stringify(normalise(value))
}

function normalise(value: unknown): unknown {
  if (value === undefined) return null
  if (value instanceof Date) return value.toISOString()
  if (Array.isArray(value)) return value.map(normalise)
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(value).sort()) {
      out[key] = normalise((value as Record<string, unknown>)[key])
    }
    return out
  }
  return value
}

function rawValue(form: AbstractControl): unknown {
  const group = form as { getRawValue?: () => unknown }
  return typeof group.getRawValue === 'function'
    ? group.getRawValue()
    : form.value
}

/**
 * Tracks whether a form differs from its baseline by comparing SERIALISED
 * values, not the dirty flag: typing a value and typing it back is clean, and
 * `markAsPristine` does not hide a real change. Call in an injection context
 * (the subscription ends with its `DestroyRef`).
 */
export function trackFormChanges(
  form: AbstractControl,
  destroyRef: DestroyRef = inject(DestroyRef)
): FormChangeTracker {
  const base = signal(serialiseFormValue(rawValue(form)))
  const now = signal(base())
  form.valueChanges
    .pipe(takeUntilDestroyed(destroyRef))
    .subscribe(() => now.set(serialiseFormValue(rawValue(form))))
  return {
    changed: computed(() => now() !== base()),
    current: () => now(),
    baseline: () => base(),
    markClean: (value?: unknown) => {
      now.set(serialiseFormValue(rawValue(form)))
      base.set(value === undefined ? now() : serialiseFormValue(value))
    }
  }
}
