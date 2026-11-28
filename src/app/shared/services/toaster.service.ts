import { Injectable, inject } from '@angular/core'
import { TranslocoService } from '@jsverse/transloco'
import { MessageService } from 'primeng/api'
import { LanguageService } from '@core/transloco/language.service'
import { toastText } from './toast-text'

type Severity = 'success' | 'error' | 'warn' | 'info'

const LIFE_MS = 3000

/**
 * Toasts through PrimeNG `MessageService`. The outlet is `toast-left` in
 * Arabic and `toast-right` otherwise (the two `p-toast` hosts of the root).
 */
@Injectable({ providedIn: 'root' })
export class ToasterService {
  private readonly messages = inject(MessageService)
  private readonly transloco = inject(TranslocoService)
  private readonly language = inject(LanguageService)

  success(message = '', title = ''): void {
    this.show('success', message, title)
  }

  error(message = '', title = ''): void {
    this.show('error', message, title)
  }

  warning(message = '', title = ''): void {
    this.show('warn', message, title)
  }

  info(message = '', title = ''): void {
    this.show('info', message, title)
  }

  clear(): void {
    this.messages.clear()
  }

  private show(severity: Severity, message: string, title: string): void {
    const detail = toastText(this.transloco, message)
    const summary = toastText(this.transloco, title)
    if (!detail && !summary) return
    this.messages.add({
      severity,
      summary,
      detail,
      key: this.language.lang() === 'ar' ? 'toast-left' : 'toast-right',
      life: LIFE_MS
    })
  }
}
