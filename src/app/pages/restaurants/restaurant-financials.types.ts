export type ShiftStatus = 'Open' | 'Closed' | 'PendingApproval'

/**
 * One shift. While `Open`, `closedAt`, `closingCash`, `expectedCash`,
 * `difference`, `differenceNote` and the review fields are null (shown as a
 * dash, never computed). There is no closer field. `difference` is the stored
 * value (counted minus expected), never recomputed.
 */
export interface Shift {
  id: string
  branchId: string
  branchNameAr?: string | null
  branchNameEn?: string | null
  status: ShiftStatus
  openedByName: string
  /** Instant with an offset; the period test is its Cairo date. */
  openedAt: string
  closedAt?: string | null
  openingCash: number
  closingCash?: number | null
  expectedCash?: number | null
  difference?: number | null
  differenceNote?: string | null
  cashSales: number
  nonCashSales: number
  reviewedByName?: string | null
  reviewedAt?: string | null
}

export interface Expense {
  id: string
  /** Cairo `yyyy-MM-dd`. */
  date: string
  categoryName?: string | null
  amount: number
  notes?: string | null
}

export interface FinancialsTotals {
  shiftCount: number
  totalSales: number
  expensesTotal: number
}

/** `GET SuperAdmin/Restaurants/{id}/Financials`. Money in `currency`. */
export interface Financials {
  /** Cairo `yyyy-MM-dd`, inclusive. */
  from: string
  to: string
  currency: string | null
  /** At most 1000, newest first. */
  shifts: Shift[]
  /** At most 1000, newest first. */
  expenses: Expense[]
  /** Cover the WHOLE range, even when the lists are cut at the cap. */
  totals: FinancialsTotals
  isTruncated: boolean
}
