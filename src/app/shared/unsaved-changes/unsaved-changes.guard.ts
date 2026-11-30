import { inject } from '@angular/core'
import type { CanDeactivateFn } from '@angular/router'
import { ConfirmService } from '@shared/services/confirm.service'
import { UnsavedChangesService } from './unsaved-changes.service'

/**
 * Leaving a route with unsaved or in-flight work asks Stay or Leave (Stay is
 * focused). Leave drops every registration so nothing fires twice.
 */
export const unsavedChangesGuard: CanDeactivateFn<unknown> = async () => {
  const unsaved = inject(UnsavedChangesService)
  if (!unsaved.hasUnsaved()) return true
  const leave = await inject(ConfirmService).confirm({
    header: 'COMMON.unsaved.leaveTitle',
    message: 'COMMON.unsaved.leaveMessage',
    acceptLabel: 'COMMON.unsaved.leave',
    rejectLabel: 'COMMON.unsaved.stay',
    focus: 'reject',
    danger: true
  })
  if (leave) unsaved.clearAll()
  return leave
}
