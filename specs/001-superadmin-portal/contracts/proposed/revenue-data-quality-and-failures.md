# Proposed contract: Revenue data quality and failed payment attempts

**PROPOSED - outside the existing 30 endpoints.** Nothing here exists on the backend yet. It extends [superadmin-dashboards-api.md](../superadmin-dashboards-api.md): all its conventions apply (Base URL, `Result<T>` envelope, camelCase, Cairo dates, period rules, status table). Consumed by `src/app/pages/revenue` (HTTP service, mock service, store, two cards).

Three parts:

1. **Endpoint #31** `GET api/SuperAdmin/Revenue/DataQuality?from&to` (new).
2. **Additive field `failedAttempts`** on the existing `GET api/SuperAdmin/Revenue/Summary` response (the existing `failedPaymentAttempts` figure stays, unchanged).
3. **Endpoint #40** `GET api/SuperAdmin/Revenue/DataQuality/{code}/Items?from&to&pageNumber&pageSize` (new): the payments behind one check, so a click on a flagged check can show what is affected.

## Auth and errors

- **Permission: `PlatformAdministration`** (policy `PermissionPlatformAdministration`, flag R), the same as every other endpoint of the dashboards contract. Note: the name `AccessSuperAdminPortal` does **not** exist on the backend; do not use it.
- Errors use the real `Result` body with the code in `error.code` (NOT ProblemDetails), except where the status table says otherwise:

  | Status | Body                                                                                  | When                                                       |
  | ------ | ------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
  | 200    | `Result<RevenueDataQuality>`                                                          | Success (a clean ledger is 200 with every count 0)         |
  | 400    | `Result`, `error.code` `SuperAdmin.Range.Invalid`                                     | `from > to` or a malformed date                            |
  | 400    | `Result`, `error.code` `SuperAdmin.Range.TooLong`                                     | More than 366 days                                         |
  | 400    | `Result`, `error.code` `SuperAdmin.Range.FutureDate`                                  | `to` after today in Cairo                                  |
  | 401    | empty body                                                                            | No, invalid or expired token                               |
  | 403    | `{ "error": "Forbidden", "permission": "...", "message": "...", "timestamp": "..." }` | Token without `PlatformAdministration`                     |
  | 500    | ProblemDetails                                                                        | Unexpected failure (the browser relies on the status only) |

## Endpoint #31: GET `SuperAdmin/Revenue/DataQuality` (R)

Query: `from`, `to` (Cairo `yyyy-MM-dd`, inclusive, same rules as `Revenue/Summary`). Nothing else is sent.

### 200 response (`value`)

```json
{
  "from": "2026-11-01",
  "to": "2026-11-30",
  "currency": "EGP",
  "checks": [
    {
      "code": "taxMismatch",
      "count": 0,
      "amountAffected": 0.0,
      "scope": "period"
    },
    {
      "code": "taxRateNot14",
      "count": 2,
      "amountAffected": 171.0,
      "scope": "period"
    },
    {
      "code": "restaurantMissing",
      "count": 2,
      "amountAffected": 342.99,
      "scope": "allTime"
    },
    {
      "code": "paidWithoutPaidAt",
      "count": 0,
      "amountAffected": 0.0,
      "scope": "allTime"
    },
    {
      "code": "nonEgpOrEmptyCurrency",
      "count": 1,
      "amountAffected": 28.5,
      "scope": "period"
    },
    {
      "code": "duplicateInvoiceRows",
      "count": 0,
      "amountAffected": 0.0,
      "scope": "allTime"
    }
  ]
}
```

| Field                     | Type   | Notes                                                                                                                                         |
| ------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `from`, `to`              | string | The applied period, echoed                                                                                                                    |
| `currency`                | string | Always `EGP`; used by the browser only to format `amountAffected`                                                                             |
| `checks`                  | array  | Always all six checks, in the order above, even when the count is 0                                                                           |
| `checks[].code`           | string | Closed set, exactly: `taxMismatch`, `taxRateNot14`, `restaurantMissing`, `paidWithoutPaidAt`, `nonEgpOrEmptyCurrency`, `duplicateInvoiceRows` |
| `checks[].count`          | int    | Rows flagged by the check (>= 0)                                                                                                              |
| `checks[].amountAffected` | number | Sum of `amount` (VAT-inclusive) of the flagged rows, 2 decimals (0 when none)                                                                 |
| `checks[].scope`          | string | `period` (limited to `from..to` by `paid_at`) or `allTime` (ignores the period)                                                               |

The browser drops a code it does not know and renders the six known ones. "Unknown product" and "payment without invoice" are **not** checks: both are impossible in the schema, so they are intentionally absent.

### Check definitions (precise conditions)

All run over `subscription_payments` joined to its invoice. Period checks use Paid rows with `paid_at` (Cairo date) inside `from..to`, the same set the Summary counts.

| Code                    | Scope   | Flagged when                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `taxMismatch`           | period  | `subtotal + tax_amount <> amount` (compared at 2 decimals)                                                                                                                                                                                                                                                                                                                          |
| `taxRateNot14`          | period  | The stored tax rate is not 14%: `abs(tax_rate - 0.14) > tolerance`. **`tax_rate` is a fraction** (`decimal(5,4)`, `0.14` means 14%), never `14`; the tolerance absorbs a rate rounded to 4 decimals from the invoice. Tolerance `0.0001` when a rate is stored. When no rate is stored, `tax_amount <> amount - Round(amount / 1.14, 2)` per the rounding rule below (no tolerance) |
| `restaurantMissing`     | allTime | `restaurant_id` has no matching restaurant row (there is no foreign key, so orphans are possible)                                                                                                                                                                                                                                                                                   |
| `paidWithoutPaidAt`     | allTime | Status is Paid and `paid_at IS NULL`. Legacy data only: such rows are not in any period, which is why the check ignores the period                                                                                                                                                                                                                                                  |
| `nonEgpOrEmptyCurrency` | period  | `currency IS NULL`, empty, or any value other than `EGP`                                                                                                                                                                                                                                                                                                                            |
| `duplicateInvoiceRows`  | allTime | More than one row for the same invoice id (`count` = surplus rows, i.e. rows minus distinct invoice ids)                                                                                                                                                                                                                                                                            |

### Rounding rule (the reference the checks compare against)

Per payment, never on a total: `Math.Round(v, 2, MidpointRounding.AwayFromZero)`.

- `net = Round(gross / 1.14)`
- `tax = Round(gross) - net`

Example: `gross = 10.00` gives `net = 8.77` and `tax = 1.23`. Three such payments sum to 26.31 net and 3.69 tax, whereas `Round(30 / 1.14)` would be 26.32.

## Endpoint #40: GET `SuperAdmin/Revenue/DataQuality/{code}/Items` (R)

**PROPOSED, outside the existing 30 endpoints and outside #31.** Lists the payment rows flagged by one check of #31, paged, for the "View affected payments" dialog of the data quality card. Same auth and `Result` conventions as above.

Path: `code` is one of the six check codes (`taxMismatch`, `taxRateNot14`, `restaurantMissing`, `paidWithoutPaidAt`, `nonEgpOrEmptyCurrency`, `duplicateInvoiceRows`). Query: `from`, `to` (Cairo `yyyy-MM-dd`, same rules as #31), `pageNumber` (integer >= 1), `pageSize` (integer **1..50**; the portal UI offers 10, 20 or 50). Anything else is 400 `SuperAdmin.Paging.Invalid`. The paging names are the ones every other list of the portal uses (`pageNumber`, not `page`) and the response is the shared `Paged` shape.

- **Period checks** (`taxMismatch`, `taxRateNot14`, `nonEgpOrEmptyCurrency`) honour `from`/`to`; **all-time checks** (`restaurantMissing`, `paidWithoutPaidAt`, `duplicateInvoiceRows`) ignore them (the range is still validated).
- Sorted by `paidAt` descending (`createdAt` when `paidAt` is null), then `paymentId` ascending, so paging is stable.
- **Consistency**: for the same `from`/`to`, `totalCount` equals `checks[code].count` of #31 (for `duplicateInvoiceRows` this holds because only the SURPLUS rows are listed: all but the oldest of each duplicate group) and the sum of `amount` over all pages equals `checks[code].amountAffected`.

### 200 response (`value`)

```json
{
  "items": [
    {
      "paymentId": "5a001ef7-0000-4000-8000-000000000002",
      "restaurantId": "00000000-0000-4000-8000-000000000003",
      "restaurantName": "Pizza Hub",
      "amount": 114.0,
      "subtotal": 103.64,
      "tax": 10.36,
      "currency": "EGP",
      "status": "Paid",
      "paidAt": "2026-11-26T10:30:00+02:00",
      "invoiceId": "6f1c2d3e-0000-4000-8000-0000000000aa",
      "createdAt": "2026-11-26T10:00:00+02:00"
    }
  ],
  "pageNumber": 1,
  "pageSize": 10,
  "totalCount": 2
}
```

| Field             | Type           | Notes                                                                                             |
| ----------------- | -------------- | ------------------------------------------------------------------------------------------------- |
| `paymentId`       | string         | The payment row id. The browser shows its first 8 characters and the full id as a tooltip         |
| `restaurantId`    | string         | No foreign key: may point to nothing                                                              |
| `restaurantName`  | string or null | `null` when the restaurant row is missing; the browser shows "Restaurant not found"               |
| `amount`          | number         | VAT-inclusive, 2 decimals, the stored value                                                       |
| `subtotal`, `tax` | number         | The stored values, as they are (never recomputed by the browser)                                  |
| `currency`        | string or null | May be empty or null: that is what `nonEgpOrEmptyCurrency` flags                                  |
| `status`          | string         | Payment status text (`Paid`, ...). Unknown values are shown as plain text                         |
| `paidAt`          | string or null | Offset-aware instant (`Z` or `+hh:mm`), or null (`paidWithoutPaidAt` rows). Shown in Africa/Cairo |
| `invoiceId`       | string or null | Used to show what duplicated rows share                                                           |
| `createdAt`       | string         | Offset-aware instant                                                                              |

No phone number, e-mail, name of a person or any other personal data is returned; the browser renders every string as plain text.

### Row definitions per check

| Code                    | The rows are                                                                                                                                    | What the browser adds                              |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `taxMismatch`           | Paid payments in the period with `subtotal + tax <> amount`                                                                                     | Nothing (the three amount columns show it)         |
| `taxRateNot14`          | Paid payments in the period whose stored rate is not 0.14 (or whose tax differs from `amount - Round(amount / 1.14, 2)` when no rate is stored) | Nothing                                            |
| `restaurantMissing`     | Every payment whose `restaurant_id` has no restaurant row                                                                                       | "Restaurant not found" in place of the name        |
| `paidWithoutPaidAt`     | Every Paid payment with `paid_at IS NULL`                                                                                                       | "No paid date" in the paid-on column               |
| `nonEgpOrEmptyCurrency` | Paid payments in the period whose currency is null, empty or not `EGP`                                                                          | A detail column with the currency or "No currency" |
| `duplicateInvoiceRows`  | The surplus rows of an invoice that has more than one row (all but the oldest), so `totalCount == count`                                        | A detail column with the shared invoice id         |

### Errors

| Status | Body                                                         | When                                                   |
| ------ | ------------------------------------------------------------ | ------------------------------------------------------ |
| 200    | `Result<Paged<Item>>`                                        | Success (a clean check is 200 with `items: []`)        |
| 400    | `Result`, `error.code` `SuperAdmin.Revenue.InvalidCheckCode` | `code` is not one of the six                           |
| 400    | `Result`, `error.code` `SuperAdmin.Range.*`                  | As #31 (`Invalid`, `TooLong`, `FutureDate`)            |
| 400    | `Result`, `error.code` `SuperAdmin.Paging.Invalid`           | `pageNumber < 1` or `pageSize` not an integer in 1..50 |
| 401    | empty body                                                   | No, invalid or expired token                           |
| 403    | `{ "error": "Forbidden", ... }`                              | Token without `PlatformAdministration`                 |
| 500    | ProblemDetails                                               | Unexpected failure                                     |

Permission: `PlatformAdministration`. The dialog calls it with its own error and Retry (`KEEP_HTTP_ERROR`); a failure never touches the rest of the revenue page.

### Open questions for the backend

1. **`tax_rate` column: ANSWERED.** It exists as `decimal(5,4)` and stores a fraction (`0.14`). `taxRateNot14` (code and name unchanged) compares against `0.14` with a small tolerance, because the stored rate may be rounded to 4 decimals from the invoice. **Decided rule:** tolerance `0.0001` on the stored rate (fraction `0.14`, so a 4-decimal rounding never flags a row) when a rate is stored; when a row has no stored rate the check is `tax_amount <> amount - Round(amount / 1.14, 2)` (the rounding rule below, no tolerance).
2. **`duplicateInvoiceRows` Items: ANSWERED (backend, 2026-12-02).** #40 lists the SURPLUS rows only (all but the oldest row of each duplicate group, oldest by `createdAt`, then `paymentId`), so `totalCount` equals the check `count` and the `amount` sum equals `amountAffected`. The mock applies the same rule (`surplusDuplicateRows` in `pages/revenue/mock/revenue-mock.data.ts`; the default seed has no duplicate group, a spec seeds some) and the items dialog needs no change: it renders whatever rows and `totalCount` come back.

## Additive: `Revenue/Summary.failedAttempts`

Added to the existing `Revenue/Summary` response. Existing fields (including `failedPaymentAttempts`) are unchanged; old clients ignore the new one.

```json
{
  "failedPaymentAttempts": 7,
  "failedAttempts": {
    "total": 7,
    "byReason": [
      {
        "reason": "The payment gateway declined this payment (PAYMENT_FAILURE).",
        "count": 4,
        "share": 0.5714
      },
      {
        "reason": "Kill Bill reported INVOICE_PAYMENT_FAILED (gateway status PLUGIN_FAILURE)",
        "count": 3,
        "share": 0.4286
      }
    ],
    "byRail": [
      { "rail": "Card", "count": 3 },
      { "rail": "Fawry", "count": 2 },
      { "rail": "MobileWallets", "count": 1 },
      { "rail": null, "count": 1 }
    ],
    "retried": 2,
    "topRestaurants": [
      {
        "restaurantId": "00000000-0000-4000-8000-000000000007",
        "name": null,
        "count": 3
      },
      {
        "restaurantId": "00000000-0000-4000-8000-000000000012",
        "name": "Pizza Hub",
        "count": 2
      }
    ]
  }
}
```

### Definitions

- **Set**: payment sessions with status Failed whose `closed_at` (Cairo date) is inside `from..to`. This is exactly the set `failedPaymentAttempts` counts, so `failedAttempts.total == failedPaymentAttempts`, `sum(byReason[].count) == total` and `sum(byRail[].count) == total`.
- `byReason[]`: grouped by the exact `failure_reason` text. The backend only stores 3 or 4 fixed **English** templates (for example "The payment gateway declined this payment (PAYMENT_FAILURE).", "Kill Bill reported INVOICE_PAYMENT_FAILED (gateway status PLUGIN_FAILURE)", "The gateway reported the payment as declined (...)"): no ids, amounts or emails, no provider payload, and no `reason_code` is planned. In the Arabic UI they show in English (accepted for now), so identical texts group with no normalisation. Sorted by `count` descending. `share = count / total`, a fraction `0..1` rounded to 4 decimals. The text is rendered by the browser as **plain text only** (never HTML), truncated with the full text in a tooltip. A null or empty reason is returned as an empty string group: `reason` is a `string`, never null.
- `byRail[]`: grouped by the payment session `rail`: `Card`, `Fawry` or `MobileWallets`. A null rail (rare) is returned as `rail: null`; the browser shows it, and any unrecognised value, in an "Unknown" bucket. Sorted by `count` descending.
- `retried` (FINAL, 2026-12-02, backend decision): the number of **failed payment sessions** in the set (the same set `failedPaymentAttempts` counts) whose **parent payment** has `retry_count >= 2`. Sessions, not distinct invoices. `retry_count` exists only on the parent subscription payment (it is NOT stored on sessions) and grows with every failure (the first failure makes it 1), so `> 0` would count every failed session; `>= 2` means the parent payment failed at least twice. Always `0 <= retried <= total`. In the example above, 7 failed sessions of which 2 belong to payments that failed 2 or more times gives `retried: 2`. UI wording: "failed attempts on payments that failed 2 or more times".
- `topRestaurants[]`: at most 5, by `count` descending (then `restaurantId` ascending). `restaurantId` has no foreign key, so `name` is **null** when the restaurant row is missing; the browser shows a neutral "Restaurant not found" label.
- An empty period returns `total: 0` with empty arrays and `retried: 0`.
- There is no product and no provider breakdown (the columns do not exist).

## Mock obligations

`RevenueMockService` (and `revenue-mock.data.ts`) must reproduce this contract:

- `getSummary` returns `failedAttempts` computed from the same seeded failed attempts as `failedPaymentAttempts` (totals always match; reasons and rails sum to `total`). The seed uses 3 fixed reason texts of exactly this style, all three rails plus a null rail, each failed attempt belongs to a parent payment that carries a `retryCount` (the parent's count grows with its failures, the first failure makes it 1; it is never stored on the session), with some parents failing several times (so `retried >= 1`), and one restaurant with a null `name` (restaurant number 7, with a parent payment failing 4 times 10 days before the seed date, so it tops the list in the default period). "Today" has an empty breakdown. `retried` is computed as the count of failed sessions in the period whose parent payment `retryCount >= 2` (sessions, not distinct invoices); the 4 demo sessions of restaurant 7 all count.
- `getDataQuality` (now on `DataQualityMockService` in `pages/data-quality/mock/`, behind its own `DATA_QUALITY_API`; the endpoints and the contract are unchanged) returns all six checks in contract order with the scopes above, validates the range with the `SuperAdmin.Range.*` codes, and honours `sa.mock.dashboardFail` (500), `sa.mock.unauthenticated` (401) and `sa.mock.forbidden` (403). Period checks are filtered by date; all-time checks ignore the period.
- Default seed: a few period findings (`taxRateNot14` x2, `nonEgpOrEmptyCurrency` x1, `taxMismatch` x1 about 100 days back) and an all-time `restaurantMissing` of 2, so the warning state shows. Setting the local-storage key `sa.mock.revenue.dataQualityClean` to `true` makes every check clear (the good state).
- `getDataQualityItems(code, { from, to, pageNumber, pageSize })` (endpoint #40, same service) is built from the same seeded rows as the checks of `getDataQuality`, so **the number of rows equals the `count` of that check** and their `amount` sums to `amountAffected` (for every range; the all-time checks whatever the range). Default seed: `taxRateNot14` x2, `nonEgpOrEmptyCurrency` x1 (USD), `taxMismatch` x1 (tax off by 1.00), `restaurantMissing` x2 (228.00 and 114.99, restaurant name `null`); `paidWithoutPaidAt` and `duplicateInvoiceRows` are 0, so their rows are not reachable from the card. It rejects an unknown code with 400 `SuperAdmin.Revenue.InvalidCheckCode`, validates the range (`SuperAdmin.Range.*`) and the paging (`SuperAdmin.Paging.Invalid`), honours the same failure flags as `getDataQuality`, and returns no rows with the clean flag. A page beyond the last is `items: []` with the right `totalCount`.
- The data quality call fails independently of the figures and the charts in the page; the card shows its own error with Retry.

## Backend answers and open points (round 2)

- `byRail` may be `null` (rare, a saved card without a method id): the UI shows "Unknown".
- `retried` = failed sessions whose parent payment has `retry_count >= 2` (superseded 2026-12-02: it was first stated as distinct invoices).
- `Expired` is not stored for invoices (only gateway sessions); the portal's derived Expired for grants is unchanged.
- Currency is a per-restaurant setting; orders have no currency column; the backend invents no default, so a restaurant with no setting has `currency: null` and is excluded from every currency-specific dashboard.
