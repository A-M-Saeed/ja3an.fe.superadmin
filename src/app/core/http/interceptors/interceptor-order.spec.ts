import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { httpInterceptors } from '../../../app.config'
import { authInterceptor } from './auth.interceptor'
import { errorInterceptor } from './error.interceptor'
import { loadingInterceptor } from './loading.interceptor'
import { retryInterceptor } from './retry.interceptor'
import { successInterceptor } from './success.interceptor'

describe('app.config interceptor order', () => {
  it('registers loading, error, retry, auth, success in that order', () => {
    expect(httpInterceptors).toEqual([
      loadingInterceptor,
      errorInterceptor,
      retryInterceptor,
      authInterceptor,
      successInterceptor
    ])
  })

  it('app.config.ts feeds that list to provideHttpClient', () => {
    const source = readFileSync(
      join(process.cwd(), 'src/app/app.config.ts'),
      'utf8'
    )
    expect(source).toContain('withInterceptors(httpInterceptors)')
    const list = source.slice(source.indexOf('httpInterceptors = ['))
    const names = [
      'loadingInterceptor',
      'errorInterceptor',
      'retryInterceptor',
      'authInterceptor',
      'successInterceptor'
    ]
    const positions = names.map((n) => list.indexOf(n))
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
    expect(positions.every((p) => p >= 0)).toBe(true)
  })
})
