import { removeLegacyStorageKeys } from './legacy-storage'

describe('removeLegacyStorageKeys', () => {
  afterEach(() => localStorage.clear())

  it('removes the orphan sa_view key and keeps the others', () => {
    localStorage.setItem('sa_view', 'cards')
    localStorage.setItem('sa_lang', 'ar')
    removeLegacyStorageKeys()
    expect(localStorage.getItem('sa_view')).toBeNull()
    expect(localStorage.getItem('sa_lang')).toBe('ar')
  })

  it('does not throw when storage is unavailable', () => {
    const spy = jest
      .spyOn(Storage.prototype, 'removeItem')
      .mockImplementation(() => {
        throw new Error('blocked')
      })
    expect(() => removeLegacyStorageKeys()).not.toThrow()
    spy.mockRestore()
  })
})
