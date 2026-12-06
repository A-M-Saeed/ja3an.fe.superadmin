import { Injectable, signal } from '@angular/core'
import type { UnsavedItem } from './unsaved-changes.types'

export interface UnsavedWorkDialogOptions {
  /** Already translated message (for example from `translateApiError`). */
  message?: string
  /** i18n key of the message, used when `message` is not given. */
  messageKey?: string
  params?: Record<string, unknown>
  /**
   * The text to list. Defaults to the current registrations; pass the result
   * of `UnsavedChangesService.clearAll()` when registrations were cleared first.
   */
  items?: UnsavedItem[]
  /** Runs when the user closes the dialog, before the promise resolves. */
  onClose?: () => void
}

export interface UnsavedWorkDialogState {
  message: string | null
  messageKey: string | null
  params: Record<string, unknown>
  items: UnsavedItem[]
}

/** Opens the single blocking `app-unsaved-work-dialog` mounted in the root. */
@Injectable({ providedIn: 'root' })
export class UnsavedWorkDialogService {
  private readonly _state = signal<UnsavedWorkDialogState | null>(null)
  private finish: (() => void) | null = null
  private itemsSource: () => UnsavedItem[] = () => []

  /** The open dialog's content, or null when closed. */
  readonly state = this._state.asReadonly()

  /** Set by `UnsavedChangesService`: where the default text list comes from. */
  setItemsSource(source: () => UnsavedItem[]): void {
    this.itemsSource = source
  }

  /** Resolves when the user closes the dialog. */
  show(options: UnsavedWorkDialogOptions = {}): Promise<void> {
    this.finish?.()
    return new Promise<void>((resolve) => {
      const done = (): void => {
        if (this.finish !== done) return
        this.finish = null
        this._state.set(null)
        options.onClose?.()
        resolve()
      }
      this.finish = done
      this._state.set({
        message: options.message ?? null,
        messageKey: options.messageKey ?? null,
        params: options.params ?? {},
        items: options.items ?? this.itemsSource()
      })
    })
  }

  /** Called by the dialog's close button. */
  close(): void {
    this.finish?.()
  }
}
