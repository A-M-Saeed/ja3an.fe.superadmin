import { NgTemplateOutlet } from '@angular/common'
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked
} from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { InputTextModule } from 'primeng/inputtext'
import { SelectModule } from 'primeng/select'
import { TextareaModule } from 'primeng/textarea'
import { LookupsStore } from '@core/lookups/lookups.store'
import { trackFormChanges } from '@shared/unsaved-changes/track-form-changes'
import { EditStore } from '../edit/edit.store'
import { toBasicsRequest } from '../edit/grant-edit-api.mappers'
import { RestaurantDetailsStore } from '../restaurant-details.store'
import { FormSaveBarComponent } from './form-save-bar.component'

/** The editable fields of the Basics form, in display order. */
export const BASICS_FIELDS = [
  'nameAr',
  'nameEn',
  'descriptionAr',
  'descriptionEn',
  'callCenterNumber',
  'cuisine',
  'priceRange',
  'facebook',
  'instagram',
  'x',
  'youtube',
  'snapchat',
  'tiktok'
] as const
export type BasicsField = (typeof BASICS_FIELDS)[number]

export const SOCIAL_FIELDS = [
  'facebook',
  'instagram',
  'x',
  'youtube',
  'snapchat',
  'tiktok'
] as const

export type BasicsValues = Record<BasicsField, string>

/** Call center: digits only, 1 to 15 (empty is allowed). No `+`. */
const CALL_CENTER = /^[0-9]{1,15}$/
const HTTPS_URL = /^https:\/\/\S+$/i

const text = (v: string | null | undefined): string => v ?? ''

/**
 * Validators of `data-model.md Validation rules > Basics`. Returns the i18n
 * key (`ERRORS.*`) of the first failing rule per field, and ONLY for fields
 * whose value differs from `baseline`, so legacy values (a short hotline, an
 * `http` link, a one-character name) can stay untouched.
 */
export function validateBasics(
  value: BasicsValues,
  baseline: BasicsValues
): Partial<Record<BasicsField, string>> {
  const errors: Partial<Record<BasicsField, string>> = {}
  const changed = (f: BasicsField): boolean => value[f] !== baseline[f]
  const trimmed = (f: BasicsField): string => value[f].trim()

  for (const f of ['nameAr', 'nameEn'] as const) {
    if (!changed(f)) continue
    const v = trimmed(f)
    if (v !== '' && (v.length < 2 || v.length > 100)) errors[f] = `ERRORS.${f}`
  }
  // At least one name: checked when either name changed.
  if (
    (changed('nameAr') || changed('nameEn')) &&
    trimmed('nameAr') === '' &&
    trimmed('nameEn') === ''
  ) {
    errors['nameAr'] = 'ERRORS.nameAr'
    errors['nameEn'] = 'ERRORS.nameEn'
  }
  for (const f of ['descriptionAr', 'descriptionEn'] as const) {
    if (changed(f) && value[f].length > 1000) errors[f] = `ERRORS.${f}`
  }
  if (changed('callCenterNumber')) {
    const v = trimmed('callCenterNumber')
    if (v !== '' && !CALL_CENTER.test(v)) {
      errors['callCenterNumber'] = 'ERRORS.callCenterNumber'
    }
  }
  for (const f of SOCIAL_FIELDS) {
    if (!changed(f)) continue
    const v = trimmed(f)
    if (v !== '' && (!HTTPS_URL.test(v) || v.length > 300)) {
      errors[f] = `ERRORS.${f}`
    }
  }
  return errors
}

/**
 * Edit form of the Basics (FE-T256): names, descriptions, call-center number,
 * cuisine and price range (lookups dropdowns) and the six social links, saved
 * as a FULL replace. Domain, subdomain and business type stay read-only in the
 * section above the form and are never sent. The logo and the ordering
 * settings are separate forms with their own save.
 */
@Component({
  selector: 'app-basics-edit',
  imports: [
    NgTemplateOutlet,
    ReactiveFormsModule,
    FormSaveBarComponent,
    InputTextModule,
    SelectModule,
    TextareaModule,
    TranslocoDirective
  ],
  templateUrl: './basics-edit.component.html',
  styleUrls: ['./section-edit-form.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BasicsEditComponent {
  private readonly edit = inject(EditStore)
  private readonly details = inject(RestaurantDetailsStore)
  private readonly lookups = inject(LookupsStore)
  private readonly transloco = inject(TranslocoService)

  protected readonly socials = SOCIAL_FIELDS
  private baseline: BasicsValues = this.read()

  protected readonly form = new FormGroup(
    Object.fromEntries(
      BASICS_FIELDS.map((f) => [f, new FormControl(this.baseline[f])])
    ) as Record<BasicsField, FormControl<string>>
  )
  private readonly tracker = trackFormChanges(this.form)
  private readonly value = signal<BasicsValues>(this.form.getRawValue())
  private readonly base = signal<BasicsValues>(this.baseline)

  protected readonly changed = this.tracker.changed
  protected readonly state = this.edit.sectionState('basics')
  /** Client-side errors (i18n keys) of the changed fields only. */
  protected readonly clientErrors = computed(() =>
    validateBasics(this.value(), this.base())
  )
  private readonly serverErrors = Object.fromEntries(
    BASICS_FIELDS.map((f) => [f, this.edit.fieldError('basics', f)])
  ) as Record<BasicsField, ReturnType<EditStore['fieldError']>>
  protected readonly canSave = computed(
    () => this.changed() && Object.keys(this.clientErrors()).length === 0
  )
  protected readonly cuisines = computed(() =>
    this.lookups.options('cuisines', this.base().cuisine || null)
  )
  protected readonly priceRanges = computed(() =>
    this.lookups.options('priceRanges', this.base().priceRange || null)
  )

  constructor() {
    this.form.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.value.set(this.form.getRawValue()))
    effect(() => {
      if (this.changed()) {
        untracked(() =>
          this.edit.markDirty('basics', {
            label: this.transloco.translate(
              'RESTAURANTS.edit.sectionTitles.basics'
            ),
            getText: () => this.typedText()
          })
        )
      } else {
        untracked(() => this.edit.markPristine('basics'))
      }
    })
  }

  /** The client error key of a field (changed fields only), or null. */
  protected clientError(field: BasicsField): string | null {
    return this.clientErrors()[field] ?? null
  }

  /** The inline error the server returned for a field, or null. */
  protected serverError(field: BasicsField): string | null {
    return this.serverErrors[field]()
  }

  /** Id of the error text of a field while it shows one (aria-describedby). */
  protected describedBy(field: BasicsField): string | null {
    return this.clientError(field) || this.serverError(field)
      ? `be-${field}-err`
      : null
  }

  protected async save(): Promise<void> {
    if (!this.canSave()) return
    const sent = this.form.getRawValue()
    const sentText = this.tracker.current()
    const ok = await this.edit.save('basics', 'basics', (api, g) =>
      api.updateBasics(g, toBasicsRequest(sent))
    )
    if (!ok) return
    this.baseline = sent
    this.base.set(sent)
    // Text typed while the request ran stays as unsaved work.
    if (this.tracker.current() === sentText) this.tracker.markClean()
  }

  protected reset(): void {
    this.form.reset(this.baseline)
    this.tracker.markClean()
    this.edit.markPristine('basics')
  }

  private read(): BasicsValues {
    const b = this.details.basics()
    return {
      nameAr: text(b?.nameAr),
      nameEn: text(b?.nameEn),
      descriptionAr: text(b?.descriptionAr),
      descriptionEn: text(b?.descriptionEn),
      callCenterNumber: text(b?.callCenterNumber),
      cuisine: text(b?.cuisine),
      priceRange: text(b?.priceRange),
      facebook: text(b?.facebook),
      instagram: text(b?.instagram),
      x: text(b?.x),
      youtube: text(b?.youtube),
      snapchat: text(b?.snapchat),
      tiktok: text(b?.tiktok)
    }
  }

  private typedText(): string {
    const v = this.form.getRawValue()
    return BASICS_FIELDS.filter((f) => v[f] !== this.baseline[f])
      .map((f) => `${f}: ${v[f]}`)
      .join('\n')
  }
}
