import type { Environment } from './environment.model'

/** Dev deployment: real HTTP services against the dev API. */
export const environment: Environment = {
  production: false,
  APIUrl: 'https://api.dev.ja3an.com/api/',
  wsUrl: 'wss://mq.dev.circle360.net/ws',
  reCaptchaSiteKey: '6Lfv28IsAAAAAIOpzXlrmFNJBzQuVpD60EiTRSGY',
  useMocks: false
}
