import { DestroyRef, Injectable, inject, signal } from '@angular/core'
import { AuthService } from '@core/auth/auth.service'
import type { UnsavedItem, UnsavedRegistration } from './unsaved-changes.types'
import { UnsavedWorkDialogService } from './unsaved-work-dialog.service'

export type { UnsavedItem, UnsavedRegistration }

/**
 * Registry of unsaved work. A form is registered while it is dirty OR saving
 * (an in-flight save is unsaved until it succeeds) and unregistered when it is
 * saved or reset. It drives the leave-page guard, the tab-close warning and
 * the session-end warning.
 */
@Injectable({ providedIn: 'root' })
export class UnsavedChangesService {
  private readonly dialog = inject(UnsavedWorkDialogService)
  private readonly registrations = new Map<string, UnsavedRegistration>()
  private readonly _count = signal(0)
  private listening = false

  /** Number of registered sections (reactive). */
  readonly count = this._count.asReadonly()

  private readonly beforeUnload = (event: BeforeUnloadEvent): void => {
    if (!this.hasUnsaved()) return
    event.preventDefault()
    event.returnValue = ''
  }

  constructor() {
    this.dialog.setItemsSource(() => this.snapshot())
    const unhook = inject(AuthService).registerSessionEndHook(() =>
      this.warnOnSessionEnd()
    )
    inject(DestroyRef).onDestroy(() => {
      unhook()
      this.detach()
    })
  }

  /** Registers (or replaces, by `sectionKey`) a dirty or saving form. */
  register(registration: UnsavedRegistration): void {
    this.registrations.set(registration.sectionKey, registration)
    this._count.set(this.registrations.size)
    this.attach()
  }

  unregister(sectionKey: string): void {
    this.registrations.delete(sectionKey)
    this._count.set(this.registrations.size)
    if (this.registrations.size === 0) this.detach()
  }

  hasUnsaved(): boolean {
    return this.registrations.size > 0
  }

  /** The registrations with their text as of now. */
  snapshot(): UnsavedItem[] {
    return [...this.registrations.values()].map((r) => ({
      sectionKey: r.sectionKey,
      label: r.label,
      text: safeText(r)
    }))
  }

  /** Drops every registration; returns the snapshot taken just before. */
  clearAll(): UnsavedItem[] {
    const items = this.snapshot()
    this.registrations.clear()
    this._count.set(0)
    this.detach()
    return items
  }

  /** Session end hook: warns (blocking) BEFORE the redirect to sign-in. */
  private async warnOnSessionEnd(): Promise<void> {
    if (!this.hasUnsaved()) return
    const items = this.clearAll()
    await this.dialog.show({
      messageKey: 'COMMON.unsaved.sessionEnd',
      items
    })
  }

  private attach(): void {
    if (this.listening) return
    window.addEventListener('beforeunload', this.beforeUnload)
    this.listening = true
  }

  private detach(): void {
    if (!this.listening) return
    window.removeEventListener('beforeunload', this.beforeUnload)
    this.listening = false
  }
}

function safeText(r: UnsavedRegistration): string {
  try {
    return r.getText() ?? ''
  } catch {
    return ''
  }
}
