import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal
} from '@angular/core'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { EditStore } from '../edit/edit.store'
import { RestaurantDetailsStore } from '../restaurant-details.store'

/** `data-model.md Validation rules > Logo`: JPG or PNG only, at most 2 MB. */
export const LOGO_MAX_BYTES = 2 * 1024 * 1024
const LOGO_TYPES: readonly string[] = ['image/jpeg', 'image/png']
const LOGO_EXTENSIONS = /\.(jpe?g|png)$/i

/** Why a file cannot be uploaded as the logo, or null when it can. */
export function logoFileError(file: File): 'type' | 'size' | null {
  const typeOk = file.type
    ? LOGO_TYPES.includes(file.type.toLowerCase())
    : LOGO_EXTENSIONS.test(file.name)
  if (!typeOk) return 'type'
  return file.size > LOGO_MAX_BYTES ? 'size' : null
}

/**
 * Logo upload (FE-T257): one image, checked in the browser (JPG or PNG, at
 * most 2 MB) before the multipart upload. The returned `logoUrl` is opaque:
 * it is shown exactly as received (no query string, no cache-busting
 * parameter) and the details are refetched once when the image fails to load.
 * There is no gallery.
 */
@Component({
  selector: 'app-logo-edit',
  imports: [TranslocoDirective],
  template: `
    <ng-container *transloco="let t">
      <section
        class="ef"
        [attr.aria-label]="t('RESTAURANTS.edit.sectionTitles.logo')">
        <h3 class="ef__title">
          {{ t('RESTAURANTS.edit.sectionTitles.logo') }}
        </h3>
        <div class="ef__logo">
          @if (logoUrl(); as url) {
            <span class="logo">
              <img
                [src]="url"
                [alt]="t('RESTAURANTS.edit.logo.current')"
                (error)="onImageError()" />
            </span>
          } @else {
            <span class="muted">{{ t('RESTAURANTS.basics.noLogo') }}</span>
          }
          <div class="ef__field">
            <label class="ef__label" for="logo-file">{{
              t('RESTAURANTS.edit.logo.choose')
            }}</label>
            <input
              id="logo-file"
              type="file"
              accept="image/jpeg,image/png"
              [disabled]="state().status === 'saving'"
              (change)="onFile($event)" />
          </div>
        </div>
        <p class="ef__hint">{{ t('RESTAURANTS.edit.logo.rules') }}</p>
        @if (clientError(); as key) {
          <p class="ef__error" role="alert">
            {{ t('RESTAURANTS.edit.logo.' + key) }}
          </p>
        } @else if (state().message; as message) {
          <p class="ef__error" role="alert">{{ message }}</p>
        }
        @if (state().status === 'saving') {
          <p class="ef__hint" role="status">
            {{ t('RESTAURANTS.edit.logo.uploading') }}
          </p>
        } @else if (state().status === 'saved' && !clientError()) {
          <p class="ef__hint" role="status">
            {{ t('RESTAURANTS.edit.state.saved') }}
          </p>
        }
      </section>
    </ng-container>
  `,
  styleUrls: ['./section-common.scss', './section-edit-form.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LogoEditComponent {
  private readonly edit = inject(EditStore)
  private readonly details = inject(RestaurantDetailsStore)
  private readonly transloco = inject(TranslocoService)

  protected readonly state = this.edit.sectionState('logo')
  /** `errorType` or `errorSize` after a rejected file, else null. */
  protected readonly clientError = signal<'errorType' | 'errorSize' | null>(
    null
  )
  /** The URL exactly as the API returned it. */
  protected readonly logoUrl = computed(
    () => this.details.basics()?.logoUrl || null
  )

  protected async onFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    const problem = logoFileError(file)
    if (problem) {
      this.clientError.set(problem === 'type' ? 'errorType' : 'errorSize')
      return
    }
    this.clientError.set(null)
    this.edit.markDirty('logo', {
      label: this.transloco.translate('RESTAURANTS.edit.sectionTitles.logo'),
      getText: () => file.name
    })
    await this.edit.save('logo', 'basics', (api, grantId) =>
      api.uploadLogo(grantId, file)
    )
  }

  /** The image failed to load (an expired presigned URL): refetch once. */
  protected onImageError(): void {
    this.details.refreshOnLogoError()
  }
}
