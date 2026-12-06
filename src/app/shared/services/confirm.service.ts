import { Injectable, inject } from '@angular/core'
import { TranslocoService } from '@jsverse/transloco'
import { ConfirmationService } from 'primeng/api'
import { toastText } from './toast-text'

export interface ConfirmOptions {
  /** Header text or i18n key (default `COMMON.confirm`). */
  header?: string
  /** Message text or i18n key. */
  message: string
  /** Interpolation params for `header` and `message` when they are keys. */
  params?: Record<string, unknown>
  /** Accept button text or key (default `COMMON.confirm`). */
  acceptLabel?: string
  /** Reject button text or key (default `COMMON.cancel`). */
  rejectLabel?: string
  /** Which button gets the focus when the dialog opens (default `reject`). */
  focus?: 'accept' | 'reject'
  /** Red accept button for destructive actions. */
  danger?: boolean
}

/**
 * Confirmation dialogs through PrimeNG `ConfirmationService`; the single
 * `p-confirmdialog` outlet is in the root template and follows the language
 * direction. `confirm()` resolves true on accept and false on reject, close or
 * Escape. A new request while one is open resolves the open one to false.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly confirmation = inject(ConfirmationService)
  private readonly transloco = inject(TranslocoService)
  private pending: ((accepted: boolean) => void) | null = null

  confirm(options: ConfirmOptions): Promise<boolean> {
    this.pending?.(false)
    return new Promise<boolean>((resolve) => {
      let settled = false
      const settle = (accepted: boolean): void => {
        if (settled) return
        settled = true
        if (this.pending === settle) this.pending = null
        resolve(accepted)
      }
      this.pending = settle
      this.confirmation.confirm({
        header: this.text(options.header ?? 'COMMON.confirm', options.params),
        message: this.text(options.message, options.params),
        acceptLabel: this.text(options.acceptLabel ?? 'COMMON.confirm'),
        rejectLabel: this.text(options.rejectLabel ?? 'COMMON.cancel'),
        defaultFocus: options.focus ?? 'reject',
        acceptButtonStyleClass: options.danger ? 'p-button-danger' : undefined,
        rejectButtonStyleClass: 'p-button-text',
        accept: () => settle(true),
        reject: () => settle(false)
      })
    })
  }

  private text(value: string, params?: Record<string, unknown>): string {
    const translated: unknown = this.transloco.translate(value, params)
    if (
      typeof translated === 'string' &&
      translated !== '' &&
      translated !== value
    ) {
      return translated
    }
    return toastText(this.transloco, value)
  }
}
