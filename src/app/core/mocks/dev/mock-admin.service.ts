import { Injectable, computed, inject } from '@angular/core'
import { AuthService } from '../../auth/auth.service'
import { TokenService } from '../../auth/token.service'

/**
 * Mock-only dev tool. The current mock admin is the `sub` of the session
 * access token (the single source of truth: nothing else is persisted for
 * it). Mock services read it at call time.
 */
@Injectable({ providedIn: 'root' })
export class MockAdminService {
  private readonly auth = inject(AuthService)
  private readonly tokens = inject(TokenService)

  readonly currentAdminId = computed(() =>
    this.tokens.subOf(this.auth.accessToken())
  )
}
