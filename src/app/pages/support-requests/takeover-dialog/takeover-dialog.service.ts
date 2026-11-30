import { Injectable, inject } from '@angular/core'
import { ConfirmService } from '@shared/services/confirm.service'

/**
 * The "take over" question (FR-046a): "This request is being handled by X.
 * Take it over?" with Confirm and Cancel, through the shared confirm dialog.
 * Resolves true only on Confirm; Cancel, Escape or close change nothing.
 * Ask again with the new name when the server reports another holder.
 */
@Injectable({ providedIn: 'root' })
export class TakeoverDialogService {
  private readonly confirmer = inject(ConfirmService)

  confirm(holderName: string): Promise<boolean> {
    return this.confirmer.confirm({
      header: 'SUPPORT.takeover.title',
      message: 'SUPPORT.takeover.message',
      params: { name: holderName },
      acceptLabel: 'SUPPORT.takeover.confirm',
      rejectLabel: 'SUPPORT.takeover.cancel',
      focus: 'reject'
    })
  }
}
