/** The single paging shape of every paged endpoint. */
export interface Paged<T> {
  items: T[]
  pageNumber: number
  pageSize: number
  totalCount: number
}

export const PAGE_SIZES = [10, 20, 50] as const
export const DEFAULT_PAGE_SIZE = 20

export interface PageParams {
  pageNumber: number
  pageSize: number
}

/** Always sends both `pageNumber` and `pageSize`, explicitly. */
export function toPageParams(
  pageNumber = 1,
  pageSize: number = DEFAULT_PAGE_SIZE
): PageParams {
  const number =
    Number.isInteger(pageNumber) && pageNumber >= 1 ? pageNumber : 1
  const size = (PAGE_SIZES as readonly number[]).includes(pageSize)
    ? pageSize
    : DEFAULT_PAGE_SIZE
  return { pageNumber: number, pageSize: size }
}
