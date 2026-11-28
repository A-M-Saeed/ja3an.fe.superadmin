import { mockStore, resetSuperAdminMockState } from './mock-store'

describe('mockStore', () => {
  beforeEach(() => {
    resetSuperAdminMockState()
    localStorage.clear()
  })

  it('persists under sa.mock.<name> with get/set/update/remove', () => {
    const s = mockStore<{ n: number }>('thing')
    expect(s.get()).toBeNull()
    s.set({ n: 1 })
    expect(localStorage.getItem('sa.mock.thing')).toBe('{"n":1}')
    expect(s.update((c) => ({ n: (c?.n ?? 0) + 1 }))).toEqual({ n: 2 })
    expect(s.get()).toEqual({ n: 2 })
    s.remove()
    expect(s.get()).toBeNull()
  })

  it('keeps a hand-typed non-JSON value as a string', () => {
    localStorage.setItem('sa.mock.flag', 'yes')
    expect(mockStore<string>('flag').get()).toBe('yes')
  })

  it('falls back to memory when localStorage throws', () => {
    const set = jest
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new Error('quota')
      })
    const get = jest
      .spyOn(Storage.prototype, 'getItem')
      .mockImplementation(() => {
        throw new Error('denied')
      })
    const s = mockStore<number>('mem')
    s.set(5)
    expect(s.get()).toBe(5)
    s.remove()
    expect(s.get()).toBeNull()
    set.mockRestore()
    get.mockRestore()
  })

  it('reset removes only sa.mock.* keys', () => {
    localStorage.setItem('sa.mock.a', '1')
    localStorage.setItem('sa.mock.b', '2')
    localStorage.setItem('sa_token', 'keep')
    localStorage.setItem('other', 'keep')
    resetSuperAdminMockState()
    expect(localStorage.getItem('sa.mock.a')).toBeNull()
    expect(localStorage.getItem('sa.mock.b')).toBeNull()
    expect(localStorage.getItem('sa_token')).toBe('keep')
    expect(localStorage.getItem('other')).toBe('keep')
  })
})
