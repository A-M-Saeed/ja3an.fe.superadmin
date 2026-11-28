export interface Environment {
  production: boolean
  APIUrl: string
  wsUrl: string
  reCaptchaSiteKey: string
  /** True: features use their mock service instead of the real HTTP service. */
  useMocks: boolean
}
