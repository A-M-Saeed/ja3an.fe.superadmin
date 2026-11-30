import { Injectable } from '@angular/core'
import { Observable, Subject } from 'rxjs'

/**
 * Tells the support requests lists that the signed-in admin changed a grant
 * (Start, Take over, Done). The lists store lives as long as its route
 * provider (it is not destroyed when the user leaves the page), so a change
 * made on another page, such as the edit page's Done, must reach it through
 * this root service.
 */
@Injectable({ providedIn: 'root' })
export class GrantsChangedService {
  private readonly subject = new Subject<void>()

  /** Emits after every own action that changed a grant. */
  readonly changed$: Observable<void> = this.subject.asObservable()

  notify(): void {
    this.subject.next()
  }
}
