# Proposed contract: Data quality page

**The backend is finished (see [Final backend behaviour](#final-backend-behaviour)); this file keeps the PROPOSED name until the contract is moved out of `proposed/`.** The page runs on mocks (`DATA_QUALITY_API`, `src/app/pages/data-quality/`). It replaces the data quality part of [revenue-data-quality-and-failures.md](revenue-data-quality-and-failures.md) (endpoints #31 and #40); every convention of [superadmin-dashboards-api.md](../superadmin-dashboards-api.md) applies (Base URL, `Result<T>` envelope, camelCase, Cairo dates, status table, `PlatformAdministration`).

## What the page shows

- Route `/data-quality`. Header: title and a Refresh button. **No period selector:** the page always sends `from` = today minus 29 days and `to` = today (Africa/Cairo), the last 30 days, because the backend still requires them.
- Three summary cards over the VISIBLE checks: Checks with issues (x of y, "of 9"), Critical, Warnings (severity `info` counts in neither). There is NO "Amount at stake" card: summing `amountAffected` across checks can count the same payment twice, so the page never adds amounts of different checks (the amount of each check is still shown on its own row).
- ONE table, no table headings. Rows are ordered by group: first "Financial & integrity" (checks of entity `payment` and checks of group `integrity`, so `paidSessionWithoutPayment`), then "Operations" (every other check: sessions, add-on purchases, billing notifications, scheduled changes, cancellations), the backend order inside each group. The group is shown as a small text chip next to the check name (it is the only chip on the row). Columns: severity (colour, icon and text), check name with its group chip and a "?" help button, one description line, count, amount and a "View rows" button (a check with count 0 shows an "OK" state and no button).
- The "?" button of a check shows a short tooltip on hover or keyboard focus and, on click, opens ONE centred modal dialog explaining the check (what it is, what it measures with its thresholds, why it matters, what to do, plus severity, scope and type). A "?" button next to Refresh opens an "About this page" modal (what the page is, the three cards, the severity states Critical, Warning and OK, and what "View rows" does). Esc, the close button and the backdrop close them and focus returns to the button.
- "View rows" opens an inline panel below the tables with the rows of that check, server-side paged (10, 25 or 50; never above 50), with entity-specific columns.
- The page shows nine of the twelve checks; see [the table](#the-twelve-checks) and `HIDDEN_CHECK_CODES`.

## The twelve checks

The backend returns all twelve, always, in this order, even when the count is 0.

| Code                        | Severity | Group        | Scope   | Entity          | Shown        | Definition                                                                                                                                                                                                                         |
| --------------------------- | -------- | ------------ | ------- | --------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `taxMismatch`               | critical | `tax`        | period  | payment         | no (removed) | `subtotal + tax_amount <> amount` (2 decimals), Paid rows in the period                                                                                                                                                            |
| `taxRateNot14`              | warning  | `tax`        | period  | payment         | no (removed) | Stored tax rate differs from 0.14 by more than the tolerance                                                                                                                                                                       |
| `restaurantMissing`         | critical | `integrity`  | allTime | payment         | yes          | Payment whose restaurant does not exist                                                                                                                                                                                            |
| `paidWithoutPaidAt`         | critical | `timing`     | allTime | payment         | yes          | Status Paid and `paid_at IS NULL`                                                                                                                                                                                                  |
| `nonEgpOrEmptyCurrency`     | warning  | `currency`   | period  | payment         | no (removed) | Currency null, empty or not `EGP`                                                                                                                                                                                                  |
| `duplicateInvoiceRows`      | critical | `integrity`  | allTime | payment         | yes          | Surplus rows of an invoice recorded more than once (all but the oldest by `createdAt`, then `paymentId`)                                                                                                                           |
| `pendingTooLong`            | warning  | `operations` | allTime | session         | yes          | Payment SESSIONS in status Created or Pending for MORE than 2 hours: an operations signal that the reaper job is failing. A Pending PAYMENT is a normal unpaid invoice and is never flagged                                        |
| `addonPurchaseStuck`        | critical | `operations` | allTime | addonPurchase   | yes          | Add-on purchases Pending 30 minutes or more after `expiresAt`, OR in status Failed (a rollback that keeps failing)                                                                                                                 |
| `paidSessionWithoutPayment` | critical | `integrity`  | allTime | session         | yes          | A payment session with status Succeeded but NO payment in Paid or Refunded status linked to it, once the grace of 10 minutes after the session closed has passed                                                                   |
| `webhookEventFailed`        | critical | `operations` | allTime | webhookEvent    | yes          | A notification from the billing system (Kill Bill) in status Failed for MORE than 2 hours, or still Received for MORE than 1 hour. A Failed event may still succeed on automatic retry for up to about a day. It has no restaurant |
| `scheduledChangeNotApplied` | critical | `operations` | allTime | scheduledChange | yes          | A plan change or add-on addition scheduled for the renewal that is Pending although its invoice was paid MORE than 60 minutes ago (provisional), or is Failed                                                                      |
| `cancellationStuck`         | warning  | `operations` | allTime | cancellation    | yes          | A subscription or add-on cancellation still Pending 10 minutes after its due time, or retried 3 times or more (kinds `FreeGrace`, `EndOfTerm`, `Immediate`, `MobileAddon`)                                                         |

Thresholds in one place: `paidSessionWithoutPayment` grace 10 minutes after closing; `webhookEventFailed` Failed over 2 hours or Received over 1 hour; `scheduledChangeNotApplied` 60 minutes after the invoice was paid (PROVISIONAL, see the open items); `cancellationStuck` grace 10 minutes or `attempts >= 3`. `paidWithoutPaidAt` stays CRITICAL (group `timing`). `cancellationStuck` is the only new WARNING.

**Privacy rule, for every check:** the API never returns a payload, an error message or a `failure_reason`. Only the flags and counters in the item DTO below (for example `hasError`, `attempts`).

**Never sum `amountAffected` across checks.** The same payment can sit behind more than one check, so the sum would double-count it; the frontend therefore has no total. Inside ONE check the amount of a linked payment is counted once per invoice (`scheduledChangeNotApplied`: two changes of the same paid invoice carry the payment amount once, the second row has amount 0). `webhookEventFailed` and `cancellationStuck` always have `amountAffected` 0.

Hidden checks: `taxMismatch`, `taxRateNot14` and `nonEgpOrEmptyCurrency` are REMOVED from the page (product owner decision). The frontend ignores them (not counted in the cards or the amount, no table row, their Items endpoint is never called). One constant list, `HIDDEN_CHECK_CODES` in `src/app/pages/data-quality/data-quality.hidden-checks.ts`, decides. A code the frontend does not know (a newer backend) is ignored too, never an error.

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

| Field                     | Type    | Notes                                                                                                                                               |
| ------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `generatedAt`             | string  | ISO instant the checks were computed (now)                                                                                                          |
| `from`, `to`, `currency`  | string  | Echoed; `currency` is `EGP`                                                                                                                         |
| `checks[].code`           | string  | One of the twelve codes (the frontend ignores a code it does not know)                                                                              |
| `checks[].severity`       | string  | `critical`, `warning` or `info`                                                                                                                     |
| `checks[].group`          | string  | Backend constant: `tax`, `integrity`, `timing`, `currency`, `operations`                                                                            |
| `checks[].scope`          | string  | `period` (limited to `from..to`) or `allTime`                                                                                                       |
| `checks[].entity`         | string  | `payment`, `session`, `addonPurchase`, `webhookEvent`, `scheduledChange` or `cancellation` (an unknown value gets a generic row and a neutral chip) |
| `checks[].count`          | integer | Rows flagged; equals `totalCount` of #40 for the same range                                                                                         |
| `checks[].amountAffected` | number  | NEVER null: 0 when nothing is at stake. For sessions and add-on purchases it is the amount of the LINKED payment, or 0                              |

## Endpoint #40: rows of one check

`GET SuperAdmin/Revenue/DataQuality/{code}/Items?from&to&pageNumber&pageSize` (`pageNumber` >= 1, `pageSize` integer 1..50). Response: the notifications paging shape `{ items, pageNumber, pageSize, totalCount }`. ONE common item DTO for every entity (shape "A": an `entity` discriminator plus a separate NULLABLE id field per entity); the fields of the other entities are `null`:

```ts
{
  entity: 'payment' |
    'session' |
    'addonPurchase' |
    'webhookEvent' |
    'scheduledChange' |
    'cancellation'
  paymentId: string | null // null: orphan session, row without a linked payment
  sessionId: string | null
  purchaseId: string | null
  eventId: string | null // webhookEvent
  scheduledChangeId: string | null
  cancellationId: string | null
  restaurantId: string | null // null: orphan session; ALWAYS null for a webhookEvent
  restaurantName: string | null // null: restaurant row missing or none
  amount: number | null // sessions, purchases, scheduled changes: linked payment, 0 (not null) if none (0 for webhookEvent and cancellation); the page shows 0 here as "Not available"
  subtotal: number | null // same
  tax: number | null // same
  currency: string | null
  status: string
  paidAt: string | null
  invoiceId: string | null
  createdAt: string | null
  pendingSince: string | null
  rail: string | null // payment rail of a session; null = unknown
  kind: string | null // add-on kind (Branches | Mobile | Upgrade; an unknown kind is shown as it is); PlanChange | AddAddon; FreeGrace | EndOfTerm | Immediate | MobileAddon
  count: number | null
  planName: string | null
  expiresAt: string | null
  eventType: string | null // webhookEvent
  source: string | null // webhookEvent
  receivedAt: string | null // webhookEvent; always equals createdAt, the page shows only this one
  processedAt: string | null // webhookEvent
  ageMinutes: number | null // webhookEvent
  quantity: number | null // scheduledChange
  appliedAt: string | null // scheduledChange
  requestedAt: string | null // cancellation
  dueAt: string | null // cancellation
  attempts: number | null // cancellation
  hasError: boolean | null // cancellation; never the error text
}
```

Sort: payments `paid_at` desc then `id` asc (as before); sessions `pendingSince` ascending (oldest first; `paidSessionWithoutPayment` by `createdAt` ascending); purchases `expiresAt` ascending; webhook events `receivedAt` ascending; scheduled changes `createdAt` ascending; cancellations `requestedAt` ascending. Period checks honour `from`/`to`; all-time checks ignore them (the range is still validated). `totalCount` equals the `count` of the check. Columns the page shows:

- Payment checks: Restaurant, Amount, Subtotal, Tax, Currency, Invoice id, Status, Paid at, Created at.
- Sessions (`pendingTooLong`): Restaurant, Pending since, Status, Payment method (`rail`, "Unknown" when null), Linked payment amount.
- Add-on purchases (`addonPurchaseStuck`): Restaurant, Add-on kind, Count, Plan, Expires at, Status, Linked payment amount.
- Sessions without a payment (`paidSessionWithoutPayment`): Restaurant, Created on, Status, Payment method, Payment id, Linked payment amount. A null restaurant, payment or rail shows "Not available" / "Unknown".
- Billing notifications (`webhookEventFailed`): Notification type, Source, Status, Received on, Processed on, Age (minutes), Notification id. No restaurant column.
- Scheduled changes (`scheduledChangeNotApplied`): Restaurant, Change, Plan, Quantity, Status, Invoice id, Linked payment amount, Created on, Applied on.
- Cancellations (`cancellationStuck`): Restaurant, Cancellation type, Status, Requested on, Due on, Attempts, Has an error (Yes/No).
- An entity the build does not know: Restaurant, Status, Created on.

## Final backend behaviour

The backend is finished. These facts override anything above that says otherwise.

- **Envelope:** every response is `Result<T>` `{ value, isSuccess, isFailure, error, validationErrors, hasValidationErrors }`; the data is under `value`. The HTTP service unwraps `res.value` (company deviation D1) and turns `isFailure` into an `ApiError`.
- **All fields serialized:** every Items row carries every field of the DTO; fields of other entities and missing values are sent as `null`, never omitted.
- **Zero amounts on rows without an invoice:** a session, add-on purchase or scheduled change without a linked invoice/payment has `amount`, `subtotal` and `tax` all `0` (NOT null). The page shows "Not available" in the linked amount cell instead of `0.00 EGP`.
- **Ordering:** payments are ordered by `paidAt ?? createdAt` descending, then `id`. The other entities keep the sort above.
- **`paymentId`** is null on session and add-on purchase rows (they are not payments).
- **Paging defaults:** `pageNumber=1`, `pageSize=10` when absent; `pageSize` 1..50.
- **Webhook rows:** `receivedAt` always equals `createdAt`; the table shows one time column ("Received on").
- **Add-on kind:** `Branches`, `Mobile` or `Upgrade`.
- **Validation order:** check code, then date range, then paging. The all-time checks validate the range too, although they ignore it.
- **Where it runs:** paging and counting happen in memory for every check except `webhookEvent`, which pages and counts in SQL.
- **`amountAffected`** is 0 for `webhookEventFailed` and `cancellationStuck`.
- **Thresholds and blind spots:**
  - `webhookEventFailed`: only billing-system (Kill Bill) events; Failed after more than 2 hours, or Received after more than 1 hour. Rows with a null date are never flagged.
  - `scheduledChangeNotApplied`: a Pending change whose invoice has a Paid payment and more than 60 minutes passed (provisional), or a Failed change (Failed never self-heals). A Pending change whose payment is Refunded is intentionally NOT flagged.
  - `cancellationStuck` (WARNING): Pending after the 10 minute grace, or `attempts >= 3`. An Immediate cancellation with a null effective date can get stuck forever (the system never retries it). An EndOfTerm cancellation with a null date is NOT flagged (known blind spot).
  - `pendingTooLong` and `paidSessionWithoutPayment`: rows with null dates are never flagged.

## Errors, timeouts

Every error code of the previous contract stays: 401, 403 `SuperAdmin.Forbidden`, 400 `SuperAdmin.Range.Invalid` / `FutureDate` / `TooLong`, 400 `SuperAdmin.Paging.Invalid`, 400 `SuperAdmin.Revenue.InvalidCheckCode` (unknown `code`; #40 only). Both calls recompute everything per call, so the client uses `LONG_TIMEOUT` (60 s) and `SKIP_RETRY`, plus `KEEP_HTTP_ERROR`: the page and the rows panel show their own error with Retry, never a global toast. A failure of #40 never touches the summary.

## Mock obligations

`DataQualityMockService` (and `data-quality-mock.data.ts`) in `pages/data-quality/mock/`:

- `getDataQuality` returns all twelve checks in the order above with the metadata of the table, `generatedAt` = now, `amountAffected` always a number; validates the range (`SuperAdmin.Range.*`); honours `sa.mock.dashboardFail` (500), `sa.mock.unauthenticated` (401), `sa.mock.forbidden` (403); `sa.mock.revenue.dataQualityClean` = `true` makes every check 0 (and every Items page empty).
- Default seed (new checks): `paidSessionWithoutPayment` x3 (an orphan, one with a non-paid linked payment, one with no restaurant; decoys: closed 5 minutes ago, Paid, Refunded, not Succeeded), `webhookEventFailed` x4 (Failed 300, 1500 and 125 minutes ago, Received 90 minutes ago; decoys: Received 59 minutes ago, Failed 100 minutes ago, Processed), `scheduledChangeNotApplied` x3 (two changes of one paid invoice, one Failed; decoys: invoice paid 45 minutes ago, invoice not paid, Applied), `cancellationStuck` x3 (overdue, 3 attempts, 4 attempts with no due date; decoys: due in the future, due 5 minutes ago, Done). Older checks: `restaurantMissing` x2, `duplicateInvoiceRows` x2 surplus rows (one invoice recorded three times), `paidWithoutPaidAt` 0, `pendingTooLong` x2 sessions (one with no linked payment and no rail), `addonPurchaseStuck` x2 (one Pending past expiry, one Failed), and the hidden checks keep their old seeds (`taxMismatch` x1 about 100 days back, `taxRateNot14` x2, `nonEgpOrEmptyCurrency` x1). The seed also holds sessions and purchases that must NOT be flagged (a recent Pending session, a Paid one, a purchase that expired 10 minutes ago, one not yet expired, a Completed one) so the definitions are exercised.
- `getDataQualityItems` is built from the same rows as the checks: the row count equals the check `count` and the `amount` of the rows sums to `amountAffected` (any range, any check). It rejects an unknown code with 400 `SuperAdmin.Revenue.InvalidCheckCode`, validates range and paging (`SuperAdmin.Paging.Invalid`), honours the failure flags, and a page beyond the last is `items: []` with the right `totalCount`.

## Backend decisions (resolved, kept for history)

1. Route move from `SuperAdmin/Revenue/DataQuality` to `SuperAdmin/DataQuality` (the frontend changes one constant).
2. The constants for `severity`, `group`, `entity` and the format of `generatedAt`.
3. `paymentId` is nullable (session or purchase without a linked payment).
4. For sessions and purchases `amount`, `subtotal`, `tax` and `amountAffected` come from the linked payment (0 when none).
5. The thresholds: 2 hours (`pendingTooLong`) and 30 minutes after expiry (`addonPurchaseStuck`).
6. `SystemSupport` sees every check.
7. Backend tests that assume six checks must be updated to twelve.
8. `taxMismatch` is removed from the page by the product owner (the backend may keep returning it, or drop it).
9. `duplicateProviderTransaction` is deferred because `fawaterk_transaction_id` is never written; `paidAtInconsistent` is not part of this contract.
10. The four new checks, the three new entity types and the nullable fields of the item DTO (this version is PROPOSED; the backend implements it later).

## Open backend items

1. (Resolved) The twelve-check version is implemented in the backend; the frontend still runs on mocks until `useMocks` is turned off.
2. The three new entity types (`webhookEvent`, `scheduledChange`, `cancellation`) need the new nullable row fields listed in the item DTO, and `restaurantId` / `restaurantName` become nullable.
3. A partial index on `webhook_event_logs` for `status <> 'Processed'`, so `webhookEventFailed` does not scan the whole table.
4. Whether the scheduled-change applier runs right after the payment (still provisional): the 60 minute threshold of `scheduledChangeNotApplied` may change.
5. Double-counting: the same payment can sit behind several checks, so the frontend never sums `amountAffected` across checks (the "Amount at stake" card was removed). Within one check the linked payment is counted once per invoice.
