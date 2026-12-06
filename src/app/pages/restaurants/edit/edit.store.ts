import {
  DestroyRef,
  Injectable,
  Signal,
  computed,
  effect,
  inject,
  signal,
  untracked
} from '@angular/core'
import { Router } from '@angular/router'
import { TranslocoService } from '@jsverse/transloco'
import { Observable, firstValueFrom } from 'rxjs'
import { AuthService } from '@core/auth/auth.service'
import { ApiError, toApiError } from '@core/http/api-error'
import { translateApiError } from '@core/http/translate-api-error'
import { ServerClock } from '@core/time/server-clock.service'
import { ConfirmService } from '@shared/services/confirm.service'
import { ToasterService } from '@shared/services/toaster.service'
import { UnsavedChangesService } from '@shared/unsaved-changes/unsaved-changes.service'
import { UnsavedWorkDialogService } from '@shared/unsaved-changes/unsaved-work-dialog.service'
import { GrantsChangedService } from '@pages/support-requests/grants-changed.service'
import { GRANTS_API } from '@pages/support-requests/support-requests-api'
import {
  GRANT_ERROR,
  Grant,
  GrantHolder
} from '@pages/support-requests/support-requests-api.types'
import {
  DetailsSection,
  RestaurantDetailsStore
} from '../restaurant-details.store'
import { GrantEditApi, EditResponse } from './grant-edit-api.types'
import { GRANT_EDIT_API } from './grant-edit-api'

/** Edit mode: `idle` before `init`, `editing`, then `ended` for good. */
export type EditPhase = 'idle' | 'editing' | 'ended'

/** Why edit mode ended (`null` while it has not). */
export type EditEndReason =
  'done' | 'expired' | 'notHolder' | 'notInProgress' | 'left'

/** Per-section save state (`pristine` to `dirty` to `saving` to `saved`/`error`). */
export type SectionStatus = 'pristine' | 'dirty' | 'saving' | 'saved' | 'error'

export interface SectionState {
  status: SectionStatus
  /** Translated text of the last failure (section level), else null. */
  message: string | null
  /** Inline field errors: translated text by field key (see `fieldKeys`). */
  fieldErrors: Readonly<Record<string, string>>
}

/** What `done()` did. */
export type DoneResult =
  'ignored' | 'blocked' | 'cancelled' | 'completed' | 'failed' | 'ended'

/** What a form passes to `markDirty` so the unsaved-work list can show it. */
export interface DirtyInfo {
  /** Already translated section label. */
  label: string
  /** The typed text offered for copying. */
  getText: () => string
}

/** Server codes that end edit mode, and the reason they map to. */
const ENDING_CODES: Readonly<Record<string, EditEndReason>> = {
  [GRANT_ERROR.expired]: 'expired',
  [GRANT_ERROR.notHolder]: 'notHolder',
  [GRANT_ERROR.notInProgress]: 'notInProgress'
}

/**
 * Codes whose failure is only the sum of its field errors: the inline texts
 * show and no section banner is added. `AggregateError` is the backend code of
 * two or more field errors at once.
 */
const VALIDATION_CODES: readonly string[] = ['Validation', 'AggregateError']

const PRISTINE: SectionState = {
  status: 'pristine',
  message: null,
  fieldErrors: {}
}

/** The branch or device a section key belongs to (`branch:1:hours` gives `branch:1`). */
function laneOf(key: string): string | null {
  const m = /^(branch|location|device):([^:]+)/.exec(key)
  if (!m) return null
  return `${m[1] === 'device' ? 'device' : 'branch'}:${m[2]}`
}

const lowerFirst = (s: string): string =>
  s ? s.charAt(0).toLowerCase() + s.slice(1) : s

/**
 * Keys under which a server field error is stored: the property path with its
 * first letter lower-cased (`Basics.NameAr` gives `basics.nameAr`) and its last
 * segment (`nameAr`, `from`), so a form can bind either by plain field name.
 */
export function fieldKeys(code: string): string[] {
  const segments = code.trim().split('.').map(lowerFirst)
  const full = segments.join('.')
  const last = segments[segments.length - 1] ?? full
  return [...new Set([full, last])]
}

/**
 * Edit mode of one restaurant for one grant (route-scoped, next to
 * `RestaurantDetailsStore`). The edit forms of the sections call
 * `save(key, target, call)`; this store owns the state machine, the unsaved
 * registrations and what happens when the server ends edit mode.
 */
@Injectable()
export class EditStore {
  private readonly editApi = inject(GRANT_EDIT_API)
  private readonly grantsApi = inject(GRANTS_API)
  private readonly details = inject(RestaurantDetailsStore)
  private readonly unsaved = inject(UnsavedChangesService)
  private readonly dialog = inject(UnsavedWorkDialogService)
  private readonly confirm = inject(ConfirmService)
  private readonly toaster = inject(ToasterService)
  private readonly transloco = inject(TranslocoService)
  private readonly router = inject(Router)
  private readonly clock = inject(ServerClock)
  private readonly grantsChanged = inject(GrantsChangedService)
  private readonly auth = inject(AuthService)

  private readonly _phase = signal<EditPhase>('idle')
  private readonly _endReason = signal<EditEndReason | null>(null)
  private readonly _grantId = signal<string | null>(null)
  private readonly _restaurantId = signal<string | null>(null)
  private readonly _grant = signal<Grant | null>(null)
  private readonly _holder = signal<GrantHolder | null>(null)
  private readonly _states = signal<Readonly<Record<string, SectionState>>>({})
  private readonly _doneRunning = signal(false)
  private readonly info = new Map<string, DirtyInfo>()
  private readonly stateSignals = new Map<string, Signal<SectionState>>()
  /** Keys whose section was left while saving: their form no longer exists. */
  private readonly abandoned = new Set<string>()
  private ending = false

  /** `idle` until `init`, `editing`, then `ended`. */
  readonly phase = this._phase.asReadonly()
  readonly endReason = this._endReason.asReadonly()
  readonly grantId = this._grantId.asReadonly()
  readonly restaurantId = this._restaurantId.asReadonly()
  /** The grant as last loaded (number, message, restaurant, version); or null. */
  readonly grant = this._grant.asReadonly()
  /** Who holds the grant (changes when the server says someone took over). */
  readonly holder = this._holder.asReadonly()
  /** Grant expiry for the banner: the last edit response, else the grant's. */
  readonly expiresAt = computed(
    () => this.details.expiresAt() ?? this._grant()?.expiresAt ?? null
  )
  readonly editing = computed(() => this._phase() === 'editing')
  /** True while any section save is in flight. */
  readonly anySaving = computed(() =>
    Object.values(this._states()).some((s) => s.status === 'saving')
  )
  /** True while any section is dirty or saving (leaving would lose work). */
  readonly hasUnsaved = computed(() =>
    Object.values(this._states()).some(
      (s) => s.status === 'dirty' || s.status === 'saving'
    )
  )
  /** The Done button is disabled while saving or while Done runs. */
  readonly doneDisabled = computed(
    () => !this.editing() || this.anySaving() || this._doneRunning()
  )

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this._phase() === 'editing') this.finish('left')
    })

    // The signed-in user changed (the mock admin switch) to someone who is not
    // the holder: the same path as the server's Grant.NotHolder.
    let firstUser = true
    effect(() => {
      const userId = this.auth.userId()
      if (firstUser) {
        firstUser = false
        return
      }
      untracked(() => {
        const holder = this._holder()
        if (this._phase() !== 'editing' || !holder || holder.id === userId) {
          return
        }
        void this.endByServer(
          new ApiError({ status: 403, code: GRANT_ERROR.notHolder, holder })
        )
      })
    })
  }

  /**
   * Starts edit mode for `grantId` (idle to editing) and loads the grant for
   * the banner and the Done flow. Calling it again with the same ids is a
   * no-op.
   */
  init(grantId: string, restaurantId: string): void {
    if (this._grantId() === grantId && this._phase() !== 'idle') return
    this._grantId.set(grantId)
    this._restaurantId.set(restaurantId)
    this._phase.set('editing')
    this._endReason.set(null)
    this.ending = false
    this.loadGrant()
  }

  /** The state signal of one section (`pristine` when never used). */
  sectionState(key: string): Signal<SectionState> {
    let s = this.stateSignals.get(key)
    if (!s) {
      s = computed(() => this._states()[key] ?? PRISTINE)
      this.stateSignals.set(key, s)
    }
    return s
  }

  /** The inline error of one field of a section, or null. */
  fieldError(key: string, field: string): Signal<string | null> {
    return computed(() => {
      const errors = this.sectionState(key)().fieldErrors
      return errors[field] ?? errors[lowerFirst(field)] ?? null
    })
  }

  /**
   * A form became different from its saved baseline: registers it with
   * `UnsavedChangesService` (it then blocks leaving the page) and sets
   * `dirty`. While it is saving it stays `saving`.
   */
  markDirty(key: string, info: DirtyInfo): void {
    if (this._phase() !== 'editing') return
    this.abandoned.delete(key)
    this.info.set(key, info)
    this.register(key)
    if (this.statusOf(key) === 'saving') return
    this.patchState(key, { status: 'dirty' })
  }

  /**
   * A form is back at its baseline (typed back, reset or just saved):
   * unregisters it. `saving` and `saved` are kept (they are not reverted).
   */
  markPristine(key: string): void {
    const status = this.statusOf(key)
    if (status === 'saving') return
    this.info.delete(key)
    this.unsaved.unregister(key)
    if (status === 'dirty' || status === 'error') {
      this.setState(key, PRISTINE)
    }
  }

  /**
   * The user chose to leave a section with unsaved text: forgets every
   * `dirty` or `error` state and its registration (`saving` is kept, the save
   * is still running; if it fails later nothing is shown or re-registered
   * because the form is gone). The forms are destroyed, so a form shown later starts
   * from the saved data.
   */
  discardUnsaved(): void {
    for (const [key, s] of Object.entries(this._states())) {
      if (s.status === 'saving') this.abandoned.add(key)
    }
    const stale = Object.entries(this._states())
      .filter(([, s]) => s.status === 'dirty' || s.status === 'error')
      .map(([key]) => key)
    if (stale.length === 0) return
    for (const key of stale) {
      this.info.delete(key)
      this.unsaved.unregister(key)
    }
    this._states.update((all) => {
      const next = { ...all }
      for (const key of stale) delete next[key]
      return next
    })
  }

  /**
   * Saves one section. `call` receives `GRANT_EDIT_API` and the grant id, so a
   * form writes `edit.save('basics', 'basics', (api, id) => api.updateBasics(id, body))`.
   * `target` tells `RestaurantDetailsStore.patchSection` how to apply the
   * `{section, expiresAt}` response (`basics`, `orderingSettings`, `settings`,
   * `branch`, `device`; the logo response is patched as `basics`).
   *
   * The section is `saving` and stays registered as unsaved until the call
   * succeeds. Resolves true on success and false otherwise (the state holds
   * the message and the field errors). A second call while the section is
   * saving is ignored (false).
   */
  async save<T>(
    key: string,
    target: DetailsSection,
    call: (api: GrantEditApi, grantId: string) => Observable<EditResponse<T>>
  ): Promise<boolean> {
    const grantId = this._grantId()
    if (this._phase() !== 'editing' || !grantId) return false
    if (this.statusOf(key) === 'saving') return false
    this.abandoned.delete(key)
    this.register(key)
    // The typed text as sent: a form that changed during the request is
    // still unsaved when the response arrives.
    const sent = this.textOf(key)
    this.setState(key, { status: 'saving', message: null, fieldErrors: {} })
    // Saves of one branch (info, hours, delivery, location) or one device run
    // one after the other: each response replaces the whole item, so an older
    // snapshot must not arrive after a newer one.
    const lane = laneOf(key)
    const turn = this.enterLane(lane)
    try {
      if (lane) {
        await turn.ready
        if (this._phase() !== 'editing') return false
      }
      const res = await firstValueFrom(call(this.editApi, grantId))
      if (this._phase() !== 'editing') return false
      this.details.patchSection(target, res.section, res.expiresAt)
      const gone = this.abandoned.delete(key)
      if (!gone && this.info.has(key) && this.textOf(key) !== sent) {
        this.setState(key, { status: 'dirty', message: null, fieldErrors: {} })
        return true
      }
      this.info.delete(key)
      this.unsaved.unregister(key)
      this.setState(key, { status: 'saved', message: null, fieldErrors: {} })
      return true
    } catch (err) {
      await this.handleSaveError(key, err)
      return false
    } finally {
      turn.release()
    }
  }

  /**
   * Done: blocked while a section is saving, then asks "Did you finish all the
   * changes requested in the message?". Yes completes the grant with its
   * CURRENT version; No stays in edit mode.
   */
  async done(): Promise<DoneResult> {
    const grantId = this._grantId()
    if (this._phase() !== 'editing' || !grantId || this._doneRunning()) {
      return 'ignored'
    }
    if (this.anySaving()) {
      this.toaster.warning('RESTAURANTS.edit.doneBlocked')
      return 'blocked'
    }
    this._doneRunning.set(true)
    try {
      const dirty = this.dirtyCount()
      if (dirty > 0) {
        const discard = await this.confirm.confirm({
          header: 'RESTAURANTS.edit.doneUnsaved.title',
          message: 'RESTAURANTS.edit.doneUnsaved.message',
          params: { count: dirty },
          acceptLabel: 'RESTAURANTS.edit.doneUnsaved.confirm',
          rejectLabel: 'RESTAURANTS.edit.doneUnsaved.cancel',
          focus: 'reject',
          danger: true
        })
        if (!discard || this._phase() !== 'editing') return 'cancelled'
      }
      const yes = await this.confirm.confirm({
        header: 'SUPPORT.doneDialog.title',
        message: 'SUPPORT.doneDialog.question',
        acceptLabel: 'SUPPORT.doneDialog.yes',
        rejectLabel: 'SUPPORT.doneDialog.no',
        focus: 'accept'
      })
      if (!yes || this._phase() !== 'editing') return 'cancelled'
      // A save may have started while the question was open.
      if (this.anySaving()) {
        this.toaster.warning('RESTAURANTS.edit.doneBlocked')
        return 'blocked'
      }
      const current = await firstValueFrom(this.grantsApi.getGrant(grantId))
      this.applyGrant(current)
      const completed = await firstValueFrom(
        this.grantsApi.complete(grantId, current.version)
      )
      this.applyGrant(completed)
      this.grantsChanged.notify()
      // Registrations first, so the leave guard cannot fire.
      this.unsaved.clearAll()
      this.finish('done')
      await this.router.navigate(['/support-requests', grantId])
      return 'completed'
    } catch (err) {
      return await this.handleDoneError(err)
    } finally {
      this._doneRunning.set(false)
    }
  }

  /**
   * The server ended edit mode (or a call proved it did). Order: (1) clear
   * every unsaved registration so `unsavedChangesGuard` cannot fire again,
   * (2) show the blocking unsaved-work dialog with the typed text and the
   * translated message (`{name}` is the holder), (3) after it closes go to the
   * read-only details of the restaurant. Runs once.
   */
  async endByServer(err: ApiError): Promise<void> {
    if (this.ending || this._phase() !== 'editing') return
    const reason = ENDING_CODES[err.code]
    if (!reason) return
    this.ending = true
    const holder = err.holder
    if (holder) this._holder.set(holder)
    const items = this.unsaved.clearAll()
    this.finish(reason)
    const message = translateApiError(err, this.transloco, {
      name: holder?.name ?? ''
    })
    await this.dialog.show({ message, items })
    const restaurantId = this._restaurantId()
    await this.router.navigate(
      restaurantId ? ['/restaurants', restaurantId] : ['/support-requests']
    )
  }

  // ---- internals ----

  private readonly lanes = new Map<string, Promise<void>>()

  /** Joins the queue of `lane`: `ready` resolves when earlier saves are done. */
  private enterLane(lane: string | null): {
    ready: Promise<void>
    release: () => void
  } {
    if (!lane) return { ready: Promise.resolve(), release: () => undefined }
    const previous = this.lanes.get(lane) ?? Promise.resolve()
    let release!: () => void
    const mine = new Promise<void>((resolve) => (release = resolve))
    const tail = previous.then(() => mine)
    this.lanes.set(lane, tail)
    void tail.then(() => {
      if (this.lanes.get(lane) === tail) this.lanes.delete(lane)
    })
    return { ready: previous, release }
  }

  private async handleSaveError(key: string, err: unknown): Promise<void> {
    const error = toApiError(err)
    // Edit mode already ended: registrations were cleared, keep them cleared.
    if (this._phase() !== 'editing' || this.ending) return
    const gone = this.abandoned.delete(key)
    if (ENDING_CODES[error.code]) {
      if (!gone) {
        this.setState(key, { status: 'error', message: null, fieldErrors: {} })
      }
      await this.endByServer(error)
      return
    }
    if (gone) {
      // The user left this section while it saved: no form shows the error and
      // the text is gone, so do not register it as unsaved again.
      this.info.delete(key)
      this.unsaved.unregister(key)
      this.setState(key, PRISTINE)
      return
    }
    const fieldErrors: Record<string, string> = {}
    for (const e of error.validationErrors) {
      const text = translateApiError(
        new ApiError({
          status: 400,
          code: 'Validation',
          validationErrors: [e]
        }),
        this.transloco
      )
      for (const k of fieldKeys(e.code)) fieldErrors[k] = text
    }
    const hasFields = Object.keys(fieldErrors).length > 0
    const message =
      hasFields && VALIDATION_CODES.includes(error.code)
        ? null
        : translateApiError(error, this.transloco)
    // The text was not saved: it stays registered (a 401 or 403 then reaches
    // the session-end warning with it).
    this.register(key)
    this.setState(key, { status: 'error', message, fieldErrors })
    if (error.code === GRANT_ERROR.targetNotFound) this.details.refresh()
  }

  private async handleDoneError(err: unknown): Promise<DoneResult> {
    const error = toApiError(err)
    if (ENDING_CODES[error.code]) {
      await this.endByServer(error)
      return 'ended'
    }
    if (error.code === GRANT_ERROR.alreadyDone) {
      this.grantsChanged.notify()
      this.unsaved.clearAll()
      this.finish('done')
      this.toaster.info(translateApiError(error, this.transloco))
      await this.router.navigate(['/support-requests', this._grantId()])
      return 'ended'
    }
    // Stale version (or any other failure): silent refetch, say why, stay.
    const text =
      translateApiError(error, this.transloco) ||
      this.transloco.translate('SUPPORT.edit.doneFailed')
    if (error.code === GRANT_ERROR.staleVersion) {
      this.loadGrant()
      this.toaster.info(text)
    } else {
      this.toaster.error(text)
    }
    return 'failed'
  }

  private loadGrant(): void {
    const id = this._grantId()
    if (!id) return
    this.grantsApi.getGrant(id).subscribe({
      next: (g) => this.applyGrant(g),
      error: () => undefined
    })
  }

  private applyGrant(grant: Grant): void {
    this.clock.sync(grant.serverNow)
    this._grant.set(grant)
    this._holder.set(grant.holder)
  }

  private finish(reason: EditEndReason): void {
    this._phase.set('ended')
    this._endReason.set(reason)
  }

  private register(key: string): void {
    const info = this.info.get(key)
    this.unsaved.register({
      sectionKey: key,
      label: info?.label ?? key,
      getText: info?.getText ?? (() => '')
    })
  }

  private dirtyCount(): number {
    return Object.values(this._states()).filter((s) => s.status === 'dirty')
      .length
  }

  private textOf(key: string): string {
    try {
      return this.info.get(key)?.getText() ?? ''
    } catch {
      return ''
    }
  }

  private statusOf(key: string): SectionStatus {
    return this._states()[key]?.status ?? 'pristine'
  }

  private patchState(key: string, patch: Partial<SectionState>): void {
    this.setState(key, { ...(this._states()[key] ?? PRISTINE), ...patch })
  }

  private setState(key: string, state: SectionState): void {
    this._states.update((s) => ({ ...s, [key]: state }))
  }
}
