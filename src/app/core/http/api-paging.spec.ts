import { DEFAULT_PAGE_SIZE, PAGE_SIZES, toPageParams } from './api-paging'

describe('toPageParams', () => {
  it('always sends pageNumber and pageSize', () => {
    expect(toPageParams()).toEqual({
      pageNumber: 1,
      pageSize: DEFAULT_PAGE_SIZE
    })
    expect(toPageParams(3, 50)).toEqual({ pageNumber: 3, pageSize: 50 })
  })

  it('exposes the allowed sizes and the default', () => {
    expect([...PAGE_SIZES]).toEqual([10, 20, 50])
    expect(DEFAULT_PAGE_SIZE).toBe(20)
  })

  it('falls back to the defaults for invalid input', () => {
    expect(toPageParams(0, 7)).toEqual({ pageNumber: 1, pageSize: 20 })
  })
})
