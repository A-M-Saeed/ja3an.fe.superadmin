import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'
import { ApiError } from '../http/api-error'
import { SA_MOCK_LATENCY, respond } from './mock-latency'
import { fail } from './mock-responses'
import { provideZeroLatencyMocks } from './testing/mock-test-providers'

describe('mock latency', () => {
  it('defaults to a random delay between 250 and 700 ms', () => {
    const fn = TestBed.inject(SA_MOCK_LATENCY)
    for (let i = 0; i < 50; i++) {
      const ms = fn()
      expect(ms).toBeGreaterThanOrEqual(250)
      expect(ms).toBeLessThanOrEqual(700)
    }
  })

  it('is overridden to zero by provideZeroLatencyMocks', () => {
    TestBed.configureTestingModule({ providers: [provideZeroLatencyMocks()] })
    expect(TestBed.inject(SA_MOCK_LATENCY)()).toBe(0)
  })

  it('emits the work result', async () => {
    await expect(firstValueFrom(respond(() => 7, 0))).resolves.toBe(7)
  })

  it('accepts a latency function', async () => {
    await expect(
      firstValueFrom(
        respond(
          () => 'x',
          () => 0
        )
      )
    ).resolves.toBe('x')
  })

  it('turns a thrown HTTP error into an ApiError', async () => {
    const err = await firstValueFrom(
      respond(() => {
        throw fail('Restaurant.NotFound', 404)
      }, 0)
    ).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect((err as ApiError).status).toBe(404)
    expect((err as ApiError).code).toBe('Restaurant.NotFound')
  })
})
