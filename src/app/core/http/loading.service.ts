import { Injectable, computed, signal } from '@angular/core'

/** Counts the requests in flight; the shell progress bar reads `isLoading`. */
@Injectable({ providedIn: 'root' })
export class LoadingService {
  private readonly _pending = signal(0)

  readonly pending = this._pending.asReadonly()
  readonly isLoading = computed(() => this._pending() > 0)

  start(): void {
    this._pending.update((n) => n + 1)
  }

  stop(): void {
    this._pending.update((n) => Math.max(0, n - 1))
  }
}
