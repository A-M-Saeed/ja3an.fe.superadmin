import { InjectionToken } from '@angular/core'
import { environment } from '@environment/environment'

/**
 * The global mock switch (AGENTS.md "Mock pattern", piece 5). It imports no
 * mock or HTTP implementation, so production code may read it freely.
 *
 * Every domain adds a `<feature>-mock-active.ts` that reads this token; the
 * domain API token factory then picks the mock service or the HTTP service.
 * Specs override it with `useMocksOverride()`.
 */
export const USE_MOCKS = new InjectionToken<boolean>('USE_MOCKS', {
  providedIn: 'root',
  factory: () => environment.useMocks
})
