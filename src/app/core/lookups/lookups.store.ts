import { DestroyRef, Injectable, computed, inject } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { Subscription } from 'rxjs'
import { TranslocoService } from '@jsverse/transloco'
import { connectResource, createResource } from '@shared/models/resource'
import {
  LookupKind,
  LookupOption,
  LookupOptionKind,
  buildOptions,
  labelOf
} from './lookup-labels'
import { LOOKUPS_API } from './lookups-api'
import { Lookups } from './lookups-api.types'

/**
 * Session-wide lookups cache (provided on the shell route next to
 * `LOOKUPS_API`). The lists load ONCE when the store is first injected; the
 * store owns its `Resource` and a `retry()`. Labels follow the active
 * language reactively (current language first, the other as fallback) and
 * show the RAW CODE for any code that is not in the response.
 */
@Injectable()
export class LookupsStore {
  private readonly api = inject(LOOKUPS_API)
  private readonly destroyRef = inject(DestroyRef)
  private readonly transloco = inject(TranslocoService)
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang()
  })
  private sub: Subscription | null = null

  /** Load state: `status` idle | loading | ready | error, `data`, `errorCode`. */
  readonly resource = createResource<Lookups>()
  readonly status = computed(() => this.resource().status)
  readonly isLoading = computed(() => this.resource().status === 'loading')
  readonly hasError = computed(() => this.resource().status === 'error')
  readonly errorCode = computed(() => this.resource().errorCode)
  /** The loaded lists, or `null` before the first successful load. */
  readonly lookups = computed(() => this.resource().data)

  constructor() {
    this.destroyRef.onDestroy(() => this.sub?.unsubscribe())
    this.load()
  }

  /** Reloads after an error (own Retry); a no-op while a load is running. */
  retry(): void {
    if (this.resource().status === 'loading') return
    this.load()
  }

  /**
   * Label of `code` in the active language (other language as fallback); the
   * raw code when it is missing from the response or the lists are not loaded.
   * Reads signals, so it is reactive inside `computed` and templates.
   * `null`, `undefined` and `''` give `''`.
   */
  label(kind: LookupKind, code: string | null | undefined): string {
    return labelOf(this.lookups()?.[kind], code, this.lang())
  }

  /**
   * Edit-dropdown options (`cuisines`, `priceRanges`) in list order with
   * labels in the active language. A `currentCode` missing from the list is
   * appended as an extra raw-labelled option (stays selectable, unchanged).
   */
  options(kind: LookupOptionKind, currentCode?: string | null): LookupOption[] {
    return buildOptions(this.lookups()?.[kind], this.lang(), currentCode)
  }

  private load(): void {
    this.sub = connectResource(this.resource, this.api.getLookups())
  }
}
