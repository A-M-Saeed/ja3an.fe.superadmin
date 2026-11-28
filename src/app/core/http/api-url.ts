import { environment } from '@environment/environment'

/** `environment.APIUrl` already ends in `/api/`; paths are `Controller/Action`. */
export function apiUrl(path: string): string {
  return environment.APIUrl + path.replace(/^\/+/, '')
}
