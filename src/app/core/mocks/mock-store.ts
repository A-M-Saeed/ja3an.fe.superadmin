/**
 * Mock persistence over `localStorage` (keys `sa.mock.<name>`) with an
 * in-memory fallback when storage throws. Mock-only: imported by mock
 * services and `core/mocks/**` only, never by production code.
 */
const PREFIX = 'sa.mock.'

const memory = new Map<string, string>()

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function parse<T>(raw: string): T {
  try {
    return JSON.parse(raw) as T
  } catch {
    // A hand-typed flag value such as `yes` is kept as the raw string.
    return raw as unknown as T
  }
}

export interface MockStore<T> {
  readonly key: string
  get(): T | null
  set(value: T): void
  update(fn: (current: T | null) => T): T
  remove(): void
}

export function mockStore<T>(name: string): MockStore<T> {
  const key = PREFIX + name
  const read = (): string | null => {
    try {
      const raw = storage()?.getItem(key) ?? null
      if (raw !== null) return raw
    } catch {
      // fall through to memory
    }
    return memory.get(key) ?? null
  }
  const store: MockStore<T> = {
    key,
    get: () => {
      const raw = read()
      return raw === null ? null : parse<T>(raw)
    },
    set: (value) => {
      const raw = JSON.stringify(value)
      try {
        const s = storage()
        if (!s) throw new Error('no storage')
        s.setItem(key, raw)
        memory.delete(key)
      } catch {
        memory.set(key, raw)
      }
    },
    update: (fn) => {
      const next = fn(store.get())
      store.set(next)
      return next
    },
    remove: () => {
      memory.delete(key)
      try {
        storage()?.removeItem(key)
      } catch {
        // storage unavailable: memory already cleared
      }
    }
  }
  return store
}

/** Removes every `sa.mock.*` key (and nothing else). */
export function resetSuperAdminMockState(): void {
  memory.clear()
  try {
    const s = storage()
    if (!s) return
    const keys: string[] = []
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i)
      if (k?.startsWith(PREFIX)) keys.push(k)
    }
    keys.forEach((k) => s.removeItem(k))
  } catch {
    // storage unavailable: memory already cleared
  }
}
