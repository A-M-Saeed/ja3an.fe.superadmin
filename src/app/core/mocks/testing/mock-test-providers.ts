import type { InjectionToken, Provider } from '@angular/core'
import { SA_MOCK_LATENCY } from '../mock-latency'
import { USE_MOCKS } from '../use-mocks'

/** Mock calls respond with no delay. */
export function provideZeroLatencyMocks(): Provider {
  return { provide: SA_MOCK_LATENCY, useValue: () => 0 }
}

/** Overrides the global mock switch for a spec. */
export function useMocksOverride(flag: boolean): Provider {
  return { provide: USE_MOCKS, useValue: flag }
}

/** Provides `impl` for an API token in a spec. */
export function provideApiToken<T>(
  token: InjectionToken<T>,
  impl: Partial<T> | T
): Provider {
  return { provide: token, useValue: impl }
}
