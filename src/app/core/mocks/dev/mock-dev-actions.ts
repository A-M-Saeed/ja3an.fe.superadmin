import { signal, type Signal } from '@angular/core'

/** An extra action the mock admin switch lists (mock only). */
export interface MockDevAction {
  id: string
  /** i18n key of the action label. */
  labelKey: string
  /** i18n key of the hint shown next to a disabled action. */
  hintKey?: string
  enabled: Signal<boolean>
  run: () => void | Promise<void>
}

const actions = signal<readonly MockDevAction[]>([])

/** Registers (or replaces, by id) an action of the mock admin switch. */
export function registerMockDevAction(action: MockDevAction): void {
  actions.update((list) => [...list.filter((a) => a.id !== action.id), action])
}

/** The registered actions, in registration order. */
export const mockDevActions: Signal<readonly MockDevAction[]> =
  actions.asReadonly()

/** Spec helper: removes every registered action. */
export function resetMockDevActions(): void {
  actions.set([])
}
