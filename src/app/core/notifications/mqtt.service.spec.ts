import { TestBed } from '@angular/core/testing'
import { EventEmitter } from 'events'
import { Subject, of } from 'rxjs'
import { AuthService } from '../auth/auth.service'
import { TokenService } from '../auth/token.service'
import { MqttMessage, MqttService, PLATFORM_TENANT_ID } from './mqtt.service'

class FakeMqttClient extends EventEmitter {
  options: { password?: string } = {}
  subscribe = jest.fn()
  unsubscribe = jest.fn()
  end = jest.fn()
}

let client: FakeMqttClient
const connectMock = jest.fn()

jest.mock('mqtt', () => ({
  __esModule: true,
  default: { connect: (...args: unknown[]) => connectMock(...args) }
}))

function jwt(claims: Record<string, unknown>): string {
  return `x.${btoa(JSON.stringify({ sub: 'user-sub', ...claims }))}.y`
}
// Lets the on-demand `import('mqtt')` settle.
const flush = () => new Promise<void>((r) => setTimeout(r))
const nowSeconds = () => Math.floor(Date.now() / 1000)
const freshToken = jwt({ exp: nowSeconds() + 300 })

describe('MqttService', () => {
  let stored: string | null
  let refresh: jest.Mock

  beforeAll(() => {
    Object.defineProperty(globalThis.crypto, 'randomUUID', {
      value: () => '12345678-0000-4000-8000-000000000000',
      configurable: true
    })
  })

  function create(token: string | null): MqttService {
    stored = token
    client = new FakeMqttClient()
    connectMock.mockReset().mockImplementation(() => client)
    refresh = jest.fn(() => {
      stored = freshToken
      return of(true)
    })
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { refresh } },
        {
          provide: TokenService,
          useValue: {
            getAccessToken: () => stored,
            subOf: () => 'user-sub'
          }
        }
      ]
    })
    return TestBed.inject(MqttService)
  }

  it('connects with MQTT 5, the platform username, the token and a sa- client id', async () => {
    const svc = create(freshToken)
    svc.connect()
    await flush()
    const [url, options] = connectMock.mock.calls[0]
    expect(url).toContain('wss://')
    expect(options).toMatchObject({
      username: `${PLATFORM_TENANT_ID}.user-sub`,
      password: freshToken,
      clientId: `${PLATFORM_TENANT_ID}.sa-12345678`,
      protocolVersion: 5,
      clean: true,
      keepalive: 30,
      reconnectPeriod: 5000,
      connectTimeout: 10000
    })
  })

  it('opens only one connection', async () => {
    const svc = create(freshToken)
    svc.connect()
    await flush()
    svc.connect()
    await flush()
    expect(connectMock).toHaveBeenCalledTimes(1)
  })

  it('does not connect without a token', async () => {
    const svc = create(null)
    svc.connect()
    await flush()
    expect(connectMock).not.toHaveBeenCalled()
    expect(svc.status()).toBe('disconnected')
  })

  it('renews a token that expires within 30 s before connecting', async () => {
    const svc = create(jwt({ exp: nowSeconds() + 10 }))
    svc.connect()
    await flush()
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(connectMock.mock.calls[0][1].password).toBe(freshToken)
  })

  it('subscribes on connect, also to topics added earlier', async () => {
    const svc = create(freshToken)
    svc.subscribe('t/1')
    svc.connect()
    await flush()
    client.emit('connect')
    expect(client.subscribe).toHaveBeenCalledWith('t/1', { qos: 0 })
    expect(svc.status()).toBe('connected')
    svc.subscribe('t/2')
    expect(client.subscribe).toHaveBeenCalledWith('t/2', { qos: 0 })
  })

  it('emits messages$ and reconnected$ only after the first connect', async () => {
    const svc = create(freshToken)
    const messages: MqttMessage[] = []
    let reconnects = 0
    svc.messages$.subscribe((m) => messages.push(m))
    svc.reconnected$.subscribe(() => (reconnects += 1))
    svc.connect()
    await flush()
    client.emit('connect')
    expect(reconnects).toBe(0)
    client.emit('message', 't/1', Buffer.from('{"a":1}'))
    expect(messages).toEqual([{ topic: 't/1', payload: '{"a":1}' }])
    client.emit('connect')
    expect(reconnects).toBe(1)
  })

  it('hands a reconnect the latest stored token', async () => {
    const svc = create(freshToken)
    svc.connect()
    await flush()
    const newer = jwt({ exp: nowSeconds() + 600 })
    stored = newer
    client.emit('reconnect')
    expect(client.options.password).toBe(newer)
    expect(svc.status()).toBe('reconnecting')
  })

  it('renews an expired token on reconnect', async () => {
    const svc = create(freshToken)
    svc.connect()
    await flush()
    const first = client
    stored = jwt({ exp: nowSeconds() - 5 })
    client = new FakeMqttClient()
    connectMock.mockImplementation(() => client)
    first.emit('reconnect')
    await flush()
    expect(first.end).toHaveBeenCalledWith(true)
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(connectMock).toHaveBeenCalledTimes(2)
  })

  it('disconnect closes the client and forgets topics', async () => {
    const svc = create(freshToken)
    svc.subscribe('t/1')
    svc.connect()
    await flush()
    svc.disconnect()
    expect(client.end).toHaveBeenCalledWith(true)
    expect(svc.status()).toBe('idle')
    svc.connect()
    await flush()
    client.emit('connect')
    expect(client.subscribe).not.toHaveBeenCalled()
  })

  it('gives up after a second refused CONNACK: ends the client, status error', async () => {
    const svc = create(freshToken)
    svc.connect()
    await flush()
    const first = client
    first.emit('connect')
    client = new FakeMqttClient()
    connectMock.mockImplementation(() => client)
    first.emit('error', Object.assign(new Error('refused'), { code: 135 }))
    await flush()
    const second = client
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(connectMock).toHaveBeenCalledTimes(2)
    second.emit('error', Object.assign(new Error('refused'), { code: 135 }))
    await flush()
    expect(second.end).toHaveBeenCalledWith(true)
    expect(svc.status()).toBe('error')
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(connectMock).toHaveBeenCalledTimes(2)
  })

  it('a second connect() while a renewal is pending does not refresh again', async () => {
    const svc = create(jwt({ exp: nowSeconds() + 10 }))
    const pending = new Subject<boolean>()
    refresh.mockReset().mockReturnValue(pending)
    svc.connect()
    svc.connect()
    expect(refresh).toHaveBeenCalledTimes(1)
    stored = freshToken
    pending.next(true)
    pending.complete()
    await flush()
    expect(connectMock).toHaveBeenCalledTimes(1)
  })
})
