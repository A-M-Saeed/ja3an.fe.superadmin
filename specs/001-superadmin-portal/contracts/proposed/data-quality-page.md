# Proposed contract: Data quality page

**PROPOSED - nothing here exists on the backend yet.** The page runs on mocks (`DATA_QUALITY_API`, `src/app/pages/data-quality/`). It replaces the data quality part of [revenue-data-quality-and-failures.md](revenue-data-quality-and-failures.md) (endpoints #31 and #40); every convention of [superadmin-dashboards-api.md](../superadmin-dashboards-api.md) applies (Base URL, `Result<T>` envelope, camelCase, Cairo dates, status table, `PlatformAdministration`).

## What the page shows

- Route `/data-quality`. Header: title, "As of `generatedAt`" (Africa/Cairo), a Refresh button. **No period selector:** the page always sends `from` = today minus 29 days and `to` = today (Africa/Cairo), the last 30 days, because the backend still requires them.
- Four summary cards over the VISIBLE checks: Checks with issues (x of y), Critical, Warnings (severity `info` counts in neither), Amount at stake (sum of `amountAffected`, EGP).
- Two tables under two headings. "Financial & integrity": payments (`payment`). "Operations": payment sessions (`session`) and add-on purchases (`addonPurchase`) together in ONE table, in the backend order. Same columns in both: severity (colour, icon and text), check name with a small text chip of its type (Payment, Payment session, Add-on purchase) and a "?" help button, one description line, count, amount and a "View rows" button (a check with count 0 shows an "OK" state and no button).
- The "?" button of a check shows a short tooltip on hover or keyboard focus and, on click, opens ONE centred modal dialog explaining the check (what it is, what it measures with its thresholds, why it matters, what to do, plus severity, scope and type). A "?" button next to Refresh opens an "About this page" modal (what the page is, the four cards, the severity states Critical, Warning and OK, and what "View rows" does). Esc, the close button and the backdrop close them and focus returns to the button.
- "View rows" opens an inline panel below the tables with the rows of that check, server-side paged (10, 25 or 50; never above 50), with entity-specific columns.
- The page shows only five of the eight checks; see [the table](#the-eight-checks) and `HIDDEN_CHECK_CODES`.

## The eight checks

The backend returns all eight, always, in this order, even when the count is 0.

| Code                    | Severity | Group        | Scope   | Entity        | Shown                   | Definition                                                                                                                                                                                  |
| ----------------------- | -------- | ------------ | ------- | ------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `taxMismatch`           | critical | `tax`        | period  | payment       | no (hidden temporarily) | `subtotal + tax_amount <> amount` (2 decimals), Paid rows in the period                                                                                                                     |
| `taxRateNot14`          | warning  | `tax`        | period  | payment       | no (removed)            | Stored tax rate differs from 0.14 by more than the tolerance                                                                                                                                |
| `restaurantMissing`     | critical | `integrity`  | allTime | payment       | yes                     | Payment whose restaurant does not exist                                                                                                                                                     |
| `paidWithoutPaidAt`     | critical | `timing`     | allTime | payment       | yes                     | Status Paid and `paid_at IS NULL`                                                                                                                                                           |
| `nonEgpOrEmptyCurrency` | warning  | `currency`   | period  | payment       | no (removed)            | Currency null, empty or not `EGP`                                                                                                                                                           |
| `duplicateInvoiceRows`  | critical | `integrity`  | allTime | payment       | yes                     | Surplus rows of an invoice recorded more than once (all but the oldest by `createdAt`, then `paymentId`)                                                                                    |
| `pendingTooLong`        | warning  | `operations` | allTime | session       | yes                     | Payment SESSIONS in status Created or Pending for MORE than 2 hours: an operations signal that the reaper job is failing. A Pending PAYMENT is a normal unpaid invoice and is never flagged |
| `addonPurchaseStuck`    | critical | `operations` | allTime | addonPurchase | yes                     | Add-on purchases Pending 30 minutes or more after `expiresAt`, OR in status Failed (a rollback that keeps failing)                                                                          |

Hidden checks: `taxRateNot14` and `nonEgpOrEmptyCurrency` are REMOVED from the page; `taxMismatch` is TEMPORARILY HIDDEN until the product owner confirms it. The frontend ignores them (not counted in the cards or the amount, no table row, their Items endpoint is never called). One constant list, `HIDDEN_CHECK_CODES` in `src/app/pages/data-quality/data-quality.hidden-checks.ts`, decides; showing `taxMismatch` again is a one-line change. A code the frontend does not know (a newer backend) is ignored too, never an error.

## Endpoint #31: summary

`GET SuperAdmin/Revenue/DataQuality?from&to` (the route stays under `Revenue` for now; the backend may move it to `SuperAdmin/DataQuality`: both route strings live in `data-quality-routes.ts`). `from`/`to`: Cairo `yyyy-MM-dd`, same range rules as before (`SuperAdmin.Range.*`, 366 days at most).

```json
{
  "generatedAt": "2026-11-28T10:30:00Z",
  "from": "2026-10-30",
  "to": "2026-11-28",
  "currency": "EGP",
  "checks": [
    {
      "code": "restaurantMissing",
      "severity": "critical",
      "group": "integrity",
      "scope": "allTime",
      "entity": "payment",
      "count": 2,
      "amountAffected": 342.99
    }
  ]
}
```

| Field                     | Type    | Notes                                                                                                                  |
| ------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------- |
| `generatedAt`             | string  | ISO instant the checks were computed (now)                                                                             |
| `from`, `to`, `currency`  | string  | Echoed; `currency` is `EGP`                                                                                            |
| `checks[].code`           | string  | One of the eight codes                                                                                                 |
| `checks[].severity`       | string  | `critical`, `warning` or `info`                                                                                        |
| `checks[].group`          | string  | Backend constant: `tax`, `integrity`, `timing`, `currency`, `operations`                                               |
| `checks[].scope`          | string  | `period` (limited to `from..to`) or `allTime`                                                                          |
| `checks[].entity`         | string  | `payment`, `session` or `addonPurchase`                                                                                |
| `checks[].count`          | integer | Rows flagged; equals `totalCount` of #40 for the same range                                                            |
| `checks[].amountAffected` | number  | NEVER null: 0 when nothing is at stake. For sessions and add-on purchases it is the amount of the LINKED payment, or 0 |

## Endpoint #40: rows of one check

`GET SuperAdmin/Revenue/DataQuality/{code}/Items?from&to&pageNumber&pageSize` (`pageNumber` >= 1, `pageSize` integer 1..50). Response: the notifications paging shape `{ items, pageNumber, pageSize, totalCount }`. ONE common item DTO for the three entities; the fields of the other entities are `null`:

```ts
{
  entity: 'payment' | 'session' | 'addonPurchase'
  paymentId: string | null // null: session or purchase without a linked payment
  restaurantId: string
  restaurantName: string | null // null: restaurant row missing
  amount: number // sessions and purchases: linked payment, 0 if none
  subtotal: number // same
  tax: number // same
  currency: string | null
  status: string
  paidAt: string | null
  invoiceId: string | null
  createdAt: string | null
  sessionId: string | null
  pendingSince: string | null
  rail: string | null // payment rail of a session; null = unknown
  purchaseId: string | null
  kind: string | null // add-on kind
  count: number | null
  planName: string | null
  expiresAt: string | null
}
```

Sort: payments `paid_at` desc then `id` asc (as before); sessions `pendingSince` ascending (oldest first); purchases `expiresAt` ascending. Period checks honour `from`/`to`; all-time checks ignore them (the range is still validated). `totalCount` equals the `count` of the check. Columns the page shows:

- Payment checks: Restaurant, Amount, Subtotal, Tax, Currency, Invoice id, Status, Paid at, Created at.
- Sessions (`pendingTooLong`): Restaurant, Pending since, Status, Payment method (`rail`, "Unknown" when null), Linked payment amount.
- Add-on purchases (`addonPurchaseStuck`): Restaurant, Add-on kind, Count, Plan, Expires at, Status, Linked payment amount.

## Errors, timeouts

Every error code of the previous contract stays: 401, 403 `SuperAdmin.Forbidden`, 400 `SuperAdmin.Range.Invalid` / `FutureDate` / `TooLong`, 400 `SuperAdmin.Paging.Invalid`, 400 `SuperAdmin.Revenue.InvalidCheckCode` (unknown `code`; #40 only). Both calls recompute everything per call, so the client uses `LONG_TIMEOUT` (60 s) and `SKIP_RETRY`, plus `KEEP_HTTP_ERROR`: the page and the rows panel show their own error with Retry, never a global toast. A failure of #40 never touches the summary.

## Mock obligations

`DataQualityMockService` (and `data-quality-mock.data.ts`) in `pages/data-quality/mock/`:

- `getDataQuality` returns all eight checks in the order above with the metadata of the table, `generatedAt` = now, `amountAffected` always a number; validates the range (`SuperAdmin.Range.*`); honours `sa.mock.dashboardFail` (500), `sa.mock.unauthenticated` (401), `sa.mock.forbidden` (403); `sa.mock.revenue.dataQualityClean` = `true` makes every check 0 (and every Items page empty).
- Default seed: `restaurantMissing` x2, `duplicateInvoiceRows` x2 surplus rows (one invoice recorded three times), `paidWithoutPaidAt` 0, `pendingTooLong` x2 sessions (one with no linked payment and no rail), `addonPurchaseStuck` x2 (one Pending past expiry, one Failed), and the hidden checks keep their old seeds (`taxMismatch` x1 about 100 days back, `taxRateNot14` x2, `nonEgpOrEmptyCurrency` x1). The seed also holds sessions and purchases that must NOT be flagged (a recent Pending session, a Paid one, a purchase that expired 10 minutes ago, one not yet expired, a Completed one) so the definitions are exercised.
- `getDataQualityItems` is built from the same rows as the checks: the row count equals the check `count` and the `amount` of the rows sums to `amountAffected` (any range, any check). It rejects an unknown code with 400 `SuperAdmin.Revenue.InvalidCheckCode`, validates range and paging (`SuperAdmin.Paging.Invalid`), honours the failure flags, and a page beyond the last is `items: []` with the right `totalCount`.

## Backend decisions pending

1. Route move from `SuperAdmin/Revenue/DataQuality` to `SuperAdmin/DataQuality` (the frontend changes one constant).
2. The constants for `severity`, `group`, `entity` and the format of `generatedAt`.
3. `paymentId` is nullable (session or purchase without a linked payment).
4. For sessions and purchases `amount`, `subtotal`, `tax` and `amountAffected` come from the linked payment (0 when none).
5. The thresholds: 2 hours (`pendingTooLong`) and 30 minutes after expiry (`addonPurchaseStuck`).
6. `SystemSupport` sees every check.
7. Backend tests that assume six checks must be updated to eight.
8. `taxMismatch` is hidden in the page pending confirmation by the product owner.
9. `duplicateProviderTransaction` is deferred because `fawaterk_transaction_id` is never written; `paidAtInconsistent` is not part of this contract.
