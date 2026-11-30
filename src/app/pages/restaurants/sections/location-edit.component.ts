import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked
} from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms'
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco'
import { ButtonModule } from 'primeng/button'
import { InputTextModule } from 'primeng/inputtext'
import {
  isInsideEgypt,
  isValidLatitude,
  isValidLongitude
} from '@core/geo/egypt-bounds'
import {
  injectTranslationTick,
  translateIfLoaded
} from '@core/transloco/translation-ready'
import type { MapPoint } from '@shared/components/zones-map/map-adapter'
import { ZonesMapComponent } from '@shared/components/zones-map/zones-map.component'
import { EditStore } from '../edit/edit.store'
import { toLocationRequest } from '../edit/grant-edit-api.mappers'
import type { Branch } from '../restaurant-details.types'
import { toLatinDigits } from './working-hours-edit.component'

/** `''` and non-numbers are NaN; the rest is the typed number. */
function parse(text: string | null): number {
  const t = toLatinDigits(text ?? '').trim()
  return t === '' ? Number.NaN : Number(t)
}

const format = (n: number | null | undefined): string =>
  n === null || n === undefined ? '' : String(n)

/**
 * Edit form of a branch location (FR-048, FR-062): the zones map in point mode
 * plus latitude and longitude inputs. A map click or a typed pair moves the
 * marker; a point outside Egypt is refused in the browser (no request, the
 * last valid point is kept). The border check of the server (`OutsideEgypt`)
 * is shown inline.
 */
@Component({
  selector: 'app-location-edit',
  imports: [
    ReactiveFormsModule,
    TranslocoDirective,
    ButtonModule,
    InputTextModule,
    ZonesMapComponent
  ],
  templateUrl: './location-edit.component.html',
  styleUrl: './location-edit.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LocationEditComponent {
  private readonly edit = inject(EditStore)
  private readonly transloco = inject(TranslocoService)
  private readonly tick = injectTranslationTick()

  readonly branch = input.required<Branch>()

  protected readonly form = new FormGroup({
    latitude: new FormControl('', { nonNullable: true }),
    longitude: new FormControl('', { nonNullable: true })
  })

  /** The last valid point: what the marker shows and what Save sends. */
  protected readonly point = signal<MapPoint | null>(null)
  /** A point (clicked or typed) was refused for being outside Egypt. */
  protected readonly rejected = signal(false)
  /** Mirrors the typed text so the number errors are signals. */
  private readonly typed = signal({ latitude: '', longitude: '' })

  private initialised = false

  protected readonly key = computed(() => `location:${this.branch().id}`)
  protected readonly state = computed(() =>
    this.edit.sectionState(this.key())()
  )
  protected readonly latServerError = computed(() =>
    this.edit.fieldError(this.key(), 'latitude')()
  )
  protected readonly lngServerError = computed(() =>
    this.edit.fieldError(this.key(), 'longitude')()
  )

  private readonly baseline = computed<MapPoint | null>(() => {
    const { latitude, longitude } = this.branch()
    return latitude == null || longitude == null
      ? null
      : { latitude, longitude }
  })
  protected readonly dirty = computed(() => {
    const p = this.point()
    const b = this.baseline()
    if (!p || !b) return p !== b
    return p.latitude !== b.latitude || p.longitude !== b.longitude
  })
  protected readonly saving = computed(() => this.state().status === 'saving')

  protected readonly latError = computed(() => this.numberError('latitude'))
  protected readonly lngError = computed(() => this.numberError('longitude'))
  protected readonly canSave = computed(
    () =>
      this.dirty() &&
      this.point() !== null &&
      !this.saving() &&
      !this.rejected() &&
      !this.latError() &&
      !this.lngError()
  )

  constructor() {
    this.form.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.onTyped())

    // Follows the saved branch while the form holds no unsaved point.
    effect(() => {
      const base = this.baseline()
      untracked(() => {
        if (
          !this.initialised ||
          !this.dirty() ||
          this.state().status === 'saved'
        ) {
          this.initialised = true
          this.reset(base)
        }
      })
    })

    effect(() => {
      const dirty = this.dirty()
      const key = this.key()
      untracked(() => {
        if (dirty) {
          this.edit.markDirty(key, {
            label: this.transloco.translate(
              'RESTAURANTS.edit.sectionTitles.location'
            ),
            getText: () => this.text()
          })
        } else {
          this.edit.markPristine(key)
        }
      })
    })
  }

  /** A map click: accepted only when inside Egypt; else the point is kept. */
  protected onMapClick(p: MapPoint): void {
    if (this.saving()) return
    if (!isInsideEgypt(p.latitude, p.longitude)) {
      this.rejected.set(true)
      return
    }
    this.accept(p)
    this.setFields(p)
  }

  /** Leaving a field: wrong text goes back to the last valid point. */
  protected onBlur(): void {
    if (!this.rejected() && !this.latError() && !this.lngError()) return
    const p = this.point()
    if (p) this.setFields(p)
    else this.form.setValue({ latitude: '', longitude: '' })
  }

  protected discard(): void {
    this.reset(this.baseline())
    this.edit.markPristine(this.key())
  }

  protected async save(): Promise<void> {
    const p = this.point()
    if (!p || !this.canSave()) return
    const branch = this.branch()
    await this.edit.save(this.key(), 'branch', (api, grantId) =>
      api.updateBranchLocation(
        grantId,
        branch.id,
        toLocationRequest(p.latitude, p.longitude, branch)
      )
    )
  }

  // ---- internals ----

  private onTyped(): void {
    const { latitude, longitude } = this.form.getRawValue()
    this.typed.set({ latitude, longitude })
    const lat = parse(latitude)
    const lng = parse(longitude)
    if (!isValidLatitude(lat) || !isValidLongitude(lng)) {
      this.rejected.set(false)
      return
    }
    if (!isInsideEgypt(lat, lng)) {
      this.rejected.set(true)
      return
    }
    this.accept({ latitude: lat, longitude: lng })
  }

  private accept(p: MapPoint): void {
    this.rejected.set(false)
    const cur = this.point()
    if (!cur || cur.latitude !== p.latitude || cur.longitude !== p.longitude) {
      this.point.set(p)
    }
  }

  private setFields(p: MapPoint): void {
    this.form.setValue({
      latitude: format(p.latitude),
      longitude: format(p.longitude)
    })
  }

  private reset(p: MapPoint | null): void {
    this.rejected.set(false)
    this.point.set(p)
    if (p) this.setFields(p)
    else this.form.setValue({ latitude: '', longitude: '' })
  }

  private text(): string {
    const p = this.point()
    return p ? `${p.latitude}, ${p.longitude}` : ''
  }

  private numberError(field: 'latitude' | 'longitude'): string | null {
    this.tick()
    const t = (key: string): string =>
      translateIfLoaded(this.transloco, key) ?? ''
    const text = this.typed()[field].trim()
    // An emptied field is invalid while a point is set (Save would send it).
    if (text === '') {
      return this.point() ? t('RESTAURANTS.edit.location.invalidNumber') : null
    }
    const n = parse(text)
    if (!Number.isFinite(n)) {
      return t('RESTAURANTS.edit.location.invalidNumber')
    }
    const ok = field === 'latitude' ? isValidLatitude(n) : isValidLongitude(n)
    return ok ? null : t(`ERRORS.${field}`)
  }
}
