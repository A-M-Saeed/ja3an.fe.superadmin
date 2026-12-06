import type { CanDeactivateFn } from '@angular/router'
import { unsavedChangesGuard } from '@shared/unsaved-changes/unsaved-changes.guard'
import { EditStore } from './edit.store'

/**
 * `canDeactivate` of every edit-mode section page. Leaving a section (to
 * another section or off the page) with unsaved or in-flight work asks the
 * same Stay or Leave question as `unsavedChangesGuard`; Leave also resets the
 * dirty state of the sections being left, so the edit store does not keep
 * counting text that was discarded. Stay keeps the user here.
 * The `EditStore` comes from the page being left (it is provided by the edit
 * shell component, which a guard cannot inject).
 */
export const editSectionLeaveGuard: CanDeactivateFn<{
  edit: EditStore
}> = async (component, ...args) => {
  const leave = await (unsavedChangesGuard(
    component,
    ...args
  ) as Promise<boolean>)
  if (leave) component.edit.discardUnsaved()
  return leave
}
