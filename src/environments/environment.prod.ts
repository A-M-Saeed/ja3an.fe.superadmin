import type { Environment } from './environment.model'

type K8sEnv = Partial<Omit<Environment, 'useMocks'>>

/**
 * Values are injected at deploy time by assets/k8s.env.js (a Kubernetes
 * configmap mounted over the empty file committed here).
 */
const K8S_ENV: K8sEnv =
  (typeof window !== 'undefined' &&
    (window as unknown as { K8S_ENV?: K8sEnv })['K8S_ENV']) ||
  {}

export const environment: Environment = {
  production: K8S_ENV.production ?? true,
  APIUrl: K8S_ENV.APIUrl ?? '',
  wsUrl: K8S_ENV.wsUrl ?? '',
  reCaptchaSiteKey: K8S_ENV.reCaptchaSiteKey ?? '',
  useMocks: false
}
