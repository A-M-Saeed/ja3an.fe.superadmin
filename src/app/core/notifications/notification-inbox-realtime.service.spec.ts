import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { Subject } from 'rxjs'
import { AuthService } from '../auth/auth.service'
import { MqttMessage, MqttService, PLATFORM_TENANT_ID } from './mqtt.service'
import {
  NotificationInboxRealtimeService,
  inboxTopic
} from './notification-inbox-realtime.service'
import { NotificationsStore } from './notifications.store'

describe('NotificationInboxRealtimeService', () => {
  let userId: ReturnType<typeof signal<string | null>>
  let messages$: Subject<MqttMessage>
  let reconnected$: Subject<void>
  let mqtt: {
    messages$: Subject<MqttMessage>
    reconnected$: Subject<void>
    subscribe: jest.Mock
    connect: jest.Mock
    status: jest.Mock
    disconnect: jest.Mock
  }
  let store: { refresh: jest.Mock }
  let svc: NotificationInboxRealtimeService

  beforeEach(() => {
    userId = signal<string | null>('u1')
    messages$ = new Subject()
    reconnected$ = new Subject()
    mqtt = {
      messages$,
      reconnected$,
      subscribe: jest.fn(),
      connect: jest.fn(),
      status: jest.fn(() => 'connected'),
      disconnect: jest.fn()
    }
    store = { refresh: jest.fn() }
    TestBed.configureTestingModule({
      providers: [
        { provide: MqttService, useValue: mqtt },
        { provide: AuthService, useValue: { userId } },
        { provide: NotificationsStore, useValue: store }
      ]
    })
    svc = TestBed.inject(NotificationInboxRealtimeService)
  })

  it('uses the empty-GUID tenant topic of the user', () => {
    expect(inboxTopic('u1')).toBe(
      `notificationInboxChanged/${PLATFORM_TENANT_ID}/u1`
    )
    svc.start()
    expect(mqtt.subscribe).toHaveBeenCalledWith(
      'notificationInboxChanged/00000000-0000-0000-0000-000000000000/u1'
    )
    expect(mqtt.connect).toHaveBeenCalled()
  })

  it('refreshes on login (start) and does not start twice for one user', () => {
    svc.start()
    svc.start()
    expect(store.refresh).toHaveBeenCalledTimes(1)
    expect(mqtt.subscribe).toHaveBeenCalledTimes(1)
  })

  it('does nothing without a user', () => {
    userId.set(null)
    svc.start()
    expect(mqtt.connect).not.toHaveBeenCalled()
  })

  it('any message on the topic refreshes and emits ping$, payload ignored', () => {
    const pings = jest.fn()
    svc.ping$.subscribe(pings)
    svc.start()
    store.refresh.mockClear()
    messages$.next({ topic: inboxTopic('u1'), payload: 'not json at all' })
    messages$.next({ topic: inboxTopic('u1'), payload: '' })
    expect(store.refresh).toHaveBeenCalledTimes(2)
    expect(pings).toHaveBeenCalledTimes(2)
  })

  it('ignores messages of other topics', () => {
    const pings = jest.fn()
    svc.ping$.subscribe(pings)
    svc.start()
    store.refresh.mockClear()
    messages$.next({ topic: inboxTopic('other'), payload: '{}' })
    expect(store.refresh).not.toHaveBeenCalled()
    expect(pings).not.toHaveBeenCalled()
  })

  it('refreshes and emits reconnect$ on reconnect', () => {
    const reconnects = jest.fn()
    svc.reconnect$.subscribe(reconnects)
    svc.start()
    store.refresh.mockClear()
    reconnected$.next()
    expect(store.refresh).toHaveBeenCalledTimes(1)
    expect(reconnects).toHaveBeenCalledTimes(1)
  })

  it('refreshes when the tab becomes visible, not when hidden', () => {
    svc.start()
    store.refresh.mockClear()
    const state = jest.spyOn(document, 'visibilityState', 'get')
    state.mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(store.refresh).not.toHaveBeenCalled()
    state.mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(store.refresh).toHaveBeenCalledTimes(1)
    state.mockRestore()
  })

  it('stop closes the connection and ends every listener', () => {
    const pings = jest.fn()
    svc.ping$.subscribe(pings)
    svc.start()
    svc.stop()
    store.refresh.mockClear()
    expect(mqtt.disconnect).toHaveBeenCalled()
    messages$.next({ topic: inboxTopic('u1'), payload: '' })
    reconnected$.next()
    document.dispatchEvent(new Event('visibilitychange'))
    expect(store.refresh).not.toHaveBeenCalled()
    expect(pings).not.toHaveBeenCalled()
  })

  it('restarts on the new topic when the user id changed', () => {
    svc.start()
    userId.set('u2')
    svc.start()
    expect(mqtt.disconnect).toHaveBeenCalledTimes(1)
    expect(mqtt.subscribe).toHaveBeenLastCalledWith(inboxTopic('u2'))
  })

  it('reopens a dead connection when the tab becomes visible or on reconnected', () => {
    svc.start()
    mqtt.connect.mockClear()
    mqtt.status.mockReturnValue('connected')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(mqtt.connect).not.toHaveBeenCalled()
    mqtt.status.mockReturnValue('error')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(mqtt.connect).toHaveBeenCalledTimes(1)
    mqtt.status.mockReturnValue('disconnected')
    reconnected$.next()
    expect(mqtt.connect).toHaveBeenCalledTimes(2)
  })
})
