import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal
} from '@angular/core'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { DialogModule } from 'primeng/dialog'
import {
  injectTranslationTick,
  translateIfLoaded
} from '@core/transloco/translation-ready'
import { UnsavedWorkDialogService } from './unsaved-work-dialog.service'

type CopyResult = 'copied' | 'failed' | null

/** Copies with the async clipboard API, falling back to `execCommand`. */
async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.insetBlockStart = '0'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    try {
      return document.execCommand('copy')
    } catch {
      return false
    } finally {
      area.remove()
    }
  }
}

/**
 * Blocking dialog (no close icon, no Escape, no mask click) that lists the
 * typed but unsaved text per section and offers to copy it. Opened through
 * `UnsavedWorkDialogService`; mounted once in the root template.
 */
@Component({
  selector: 'app-unsaved-work-dialog',
  imports: [TranslocoDirective, DialogModule, ButtonModule],
  template: `
    <ng-container *transloco="let t">
      <p-dialog
        [visible]="state() !== null"
        [modal]="true"
        [closable]="false"
        [closeOnEscape]="false"
        [dismissableMask]="false"
        [draggable]="false"
        [resizable]="false"
        [style]="{ width: '34rem', maxWidth: '92vw' }"
        [header]="t('COMMON.unsaved.workTitle')">
        <p class="message">{{ message() }}</p>
        @if (texts().length) {
          <p class="intro">{{ t('COMMON.unsaved.workIntro') }}</p>
          @for (item of texts(); track item.sectionKey) {
            <section class="item">
              <h3 class="label">{{ item.label }}</h3>
              <pre class="text" dir="auto">{{ item.text }}</pre>
            </section>
          }
        }
        <p class="status" role="status" aria-live="polite">
          @switch (result()) {
            @case ('copied') {
              {{ t('COMMON.unsaved.copied') }}
            }
            @case ('failed') {
              {{ t('COMMON.unsaved.copyFailed') }}
            }
          }
        </p>
        <ng-template #footer>
          @if (texts().length) {
            <p-button
              severity="secondary"
              [outlined]="true"
              icon="pi pi-copy"
              [label]="t('COMMON.unsaved.copy')"
              (onClick)="copy()" />
          }
          <p-button [label]="t('COMMON.close')" (onClick)="close()" />
        </ng-template>
      </p-dialog>
    </ng-container>
  `,
  styles: `
    .message,
    .intro {
      margin: 0 0 0.75rem;
    }
    .item {
      margin-block-end: 0.75rem;
    }
    .label {
      margin: 0 0 0.25rem;
      font-size: 0.9rem;
      font-weight: 600;
    }
    .text {
      margin: 0;
      padding: 0.5rem 0.75rem;
      max-block-size: 10rem;
      overflow: auto;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      font: inherit;
      border: 1px solid var(--p-content-border-color, #ddd);
      border-radius: 0.5rem;
      user-select: text;
    }
    .status {
      margin: 0;
      min-block-size: 1.25rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class UnsavedWorkDialogComponent {
  private readonly dialog = inject(UnsavedWorkDialogService)
  private readonly transloco = inject(TranslocoService)

  private readonly tick = injectTranslationTick()
  protected readonly state = this.dialog.state
  protected readonly result = signal<CopyResult>(null)

  /** Sections that actually hold text. */
  protected readonly texts = computed(() =>
    (this.state()?.items ?? []).filter((i) => i.text.trim() !== '')
  )

  protected readonly message = computed(() => {
    const s = this.state()
    if (!s) return ''
    if (s.message) return s.message
    this.tick()
    return (
      translateIfLoaded(
        this.transloco,
        s.messageKey ?? 'COMMON.unsaved.defaultMessage',
        s.params
      ) ?? ''
    )
  })

  protected async copy(): Promise<void> {
    const text = this.texts()
      .map((i) => `${i.label}\n${i.text}`)
      .join('\n\n')
    this.result.set((await copyToClipboard(text)) ? 'copied' : 'failed')
  }

  protected close(): void {
    this.result.set(null)
    this.dialog.close()
  }
}
