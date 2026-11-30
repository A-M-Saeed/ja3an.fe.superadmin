# Proposed API: Restaurants revenue dashboard (platform level)

**Status: PROPOSED - needs backend team decision.** These endpoints are outside the 30 of the contract (`superadmin-dashboards-api.md`, `superadmin-grants-api.md`). The portal builds a typed interface, an HTTP service, a mock and an `InjectionToken` for them (`pages/restaurants-revenue/restaurants-revenue-*`), so the UI works against the mock until the backend decides.

## What the portal does

`/restaurants-revenue` (nav label "Restaurants revenue", the old `/restaurants-sales` redirects to it) is a carbon copy of the restaurant owner's Dashboard (`ja3an.fe.admin`, `/ent/dashboard`) at platform level:

- Header with "Updated ..." and a refresh button; filters: **currency** (default EGP, EGP / USD / SAR, never mixed), **restaurant search / multi-select** (empty = all restaurants of the currency), **branches** (shown only when exactly one restaurant is selected and it has branches), **period** (Today, 7 days, 30 days default, This month, Custom; Cairo time).
- Four KPI tiles (Revenue, Orders, Average order, Conversion), each with the change against the previous period.
- Cards: Revenue over time, Where orders come from (channels and order type), Order handling (acceptance, rejections, median times, "Right now"), Busiest times (heatmap), Top items (**only with exactly one restaurant selected**), Payments, **Restaurants** (ranking by revenue; replaces the owner's Branches card).
- **Dropped**: the Customers card (no platform-level customer data). **Conversion**: no menu-view data exists at platform level, so the tile always shows the degraded state "Menu views aren't available yet" (not an error; the portal sends no request for it).
- **Selection-driven view** (decided with the product owner): what the four tiles and the revenue chart show depends on how many restaurants are selected (table below). `platformAverage` (see Business definitions) feeds the "no selection" view on its own, and is the secondary line / dashed guide of the other two.

| Selection                              | Tiles (primary value, delta chip, sparkline, previous period)                                                                                            | Secondary line              | Revenue over time                                                                                                                          |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| none (all restaurants of the currency) | the **average per restaurant** (`platformAverage`); caption "Average per restaurant"                                                                     | none                        | the average line only (solid), with its previous period                                                                                    |
| exactly one                            | that restaurant (`kpis`)                                                                                                                                 | "Average: X"                | the restaurant's line, its previous period (dashed) and the dashed platform-average line                                                   |
| two or more                            | the selection's **combined** figures (`kpis`: revenue and orders summed, average order = total revenue / total orders); caption "N restaurants selected" | "Average per restaurant: X" | **one solid line per selected restaurant** (`series.byRestaurant`, up to 6) plus the dashed platform-average line; no previous-period line |

Conversion always shows "Menu views aren't available yet". The six line colours are the `--viz-series-1..6` tokens in rank order (colour-blind-safe, light, dark and blue themes); the legend names each restaurant (Arabic or English name by language).

- Every card loads, fails and retries on its own (five independent calls). Auto-refresh every 3 minutes while the tab is visible; the refresh button re-reads today's Cairo date.

## Conventions (unchanged from the main contract)

- Base URL `environment.APIUrl + 'SuperAdmin/Dashboard/<Action>'`, camelCase JSON, enums as strings, money as JSON numbers with 2 decimals.
- Every response body, success and failure, is the real `Result<T>`. Failures put the code in `error.code` (NOT ProblemDetails).
- The real base permission is **`PlatformAdministration`** (held by SystemOwner, SystemAdmin and SystemSupport). `AccessSuperAdminPortal` does not exist on the backend and must not be used.
- 401 has an empty body; 403 for a missing permission is `{ error, permission, message, timestamp }` (not a `Result`), as in the main contract. 500 is ProblemDetails (the browser maps it to `Server`).
- Responses carry `Cache-Control: no-store`.
- Never returned: the blacklist of the main contract (customers' personal data, credentials, tokens, IPs). Customers appear only as aggregate counts (none are returned here).

## Retired: `POST SuperAdmin/Dashboard/RestaurantsSales` (endpoint 9 of the main contract)

The page no longer uses `RestaurantsSales` (top 4 restaurants plus an "average of the others" line, `totals`, `netSales`). The portal drops its client, mock and types. Consequences:

- **"Net sales" is no longer shown anywhere.** Refunds are shown apart in the Payments card (as in the owner dashboard) and are **never netted from revenue**; recorded expenses are not shown.
- The "top 4 + average of the others" line selection rule (FR-029) disappears; the chart shows the selection's own series and a per-restaurant **average** series (definition below).
- The backend does not need to build `RestaurantsSales`. If it already did, it is unused by the portal.

## Endpoints

All are `GET`. Phase 1 is the minimum for the page to show real numbers; phase 2 fills the remaining cards (the portal degrades each card on its own, so phase 1 can ship first).

| #   | Endpoint                                      | Phase | Feeds                                                          |
| --- | --------------------------------------------- | ----- | -------------------------------------------------------------- |
| 1   | GET `SuperAdmin/Dashboard/Overview`           | 1     | KPI tiles, Revenue over time, Where orders come from, Payments |
| 2   | GET `SuperAdmin/Dashboard/RestaurantsRanking` | 1     | Restaurants card                                               |
| 3   | GET `SuperAdmin/Dashboard/Operations`         | 2     | Order handling (and the refund alert in Payments)              |
| 4   | GET `SuperAdmin/Dashboard/Heatmap`            | 2     | Busiest times                                                  |
| 5   | GET `SuperAdmin/Dashboard/TopItems`           | 2     | Top items (exactly one restaurant)                             |

### Query (identical for the five calls)

| Parameter       | Type   | Rules                                                                                                                                 |
| --------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `from`          | date   | Cairo `yyyy-MM-dd`, inclusive. Required.                                                                                              |
| `to`            | date   | Cairo `yyyy-MM-dd`, inclusive, `>= from`, not after today in Cairo, range at most 366 days. Required.                                 |
| `currency`      | string | `^[A-Z]{3}$`, default `EGP`. Only restaurants whose `Currency` setting equals it take part; a restaurant without a setting is `EGP`.  |
| `restaurantIds` | guid[] | Repeated parameter (`restaurantIds=a&restaurantIds=b`). Optional. **Empty = all restaurants of the currency.** At most 200, distinct. |
| `branchIds`     | guid[] | Repeated parameter. Optional. Only with **exactly one** restaurant in `restaurantIds`; each must belong to it. At most 50.            |

> **Open decision: URL length of `restaurantIds`.** The five reads are `GET` and repeat `restaurantIds` once per selected restaurant. A guid with its parameter name is about 50 bytes, so 200 ids make a URL of roughly 10 KB, which can pass the 8 KB request-line limit of common proxies and servers (the request then fails with 414 or 400 before reaching the API). The UI sends exactly what the user selected and **does not truncate**. Backend and frontend must choose one:
>
> 1. **POST with a body** for the five reads (`restaurantIds` in the JSON body, same rules), keeping the 200 maximum; or
> 2. **Cap `restaurantIds` at 50** (about 2.6 KB, safe), with "all restaurants of the currency" expressed by an empty list (already the rule above); a selection of more than 50 would then need the UI to refuse it or fall back to "all" explicitly, which is a product decision.
>
> Until decided, a selection of more than 50 restaurants is an open risk, not a handled case.

The period is `[from, to]`; the **previous period** is the same number of days ending the day before `from` (`previousFrom = from - length`, `previousTo = from - 1`). Series are hourly (24 buckets, Cairo hours) when `from = to`, otherwise daily, **zero-filled by the client**: a bucket without orders may be omitted. All times and weekdays are **Cairo local**.

### Business definitions

- **Revenue** = sum of the totals of the orders that are **not** cancelled, test, deleted or abandoned. An order the staff rejected is a cancelled order with a reason, so it is excluded too. **Refunds are not netted.**
- **Orders** = number of those orders. **Average order** = revenue / orders (0 when no orders).
- **Median accept** = median seconds from placing to accepting, over the accepted orders. **Median complete** = median seconds from accepting to completing, over the completed orders.
- **Accepted / Rejected / Decided**: `decided = accepted + rejected`; percentages are of `decided`, `null` when `decided = 0`.
- **`changePercent`** = `(current - previous) / previous * 100`, `null` when `previous = 0`. The client recomputes the sign and uses the value only for its size.
- **Platform average** (`platformAverage`, Overview only): taken over **all restaurants of the selected currency that have sales greater than 0 in the period, INCLUDING the selected ones** (the selection never changes it). `revenue` and `orders` = total / number of those restaurants; `averageOrder` = total revenue / total orders (weighted, not a mean of means); the per-bucket `series` is the mean per restaurant of each bucket. The `previous` side is computed the same way over the previous period (its own restaurant set). `restaurantCount` is the number of restaurants behind `current`; `0` means no average exists (all values `0`, series empty).
- **Restaurant lines** (`series.byRestaurant`, Overview only): present **only when `restaurantIds` has 2 or more entries** (omitted otherwise). One entry per selected restaurant with its own revenue and orders per bucket (same buckets, branch filter does not apply because branches need exactly one restaurant). Restaurants without sales in the period have no line. Entries are the **top 6 by revenue in the period**, highest first (ties by name, then id); `byRestaurantTruncated` is `true` when more restaurants had sales than lines returned, and `totalSelected` is the number of restaurants selected (the N of "Showing top 6 of N").
- **Branch filter**: applies to the selection's figures only (never to `platformAverage`).
- **Live** (`Operations.live`) is **right now** and platform / selection wide: it ignores `from` / `to` and the branch filter.

### 1. GET `SuperAdmin/Dashboard/Overview` (phase 1)

200 response (`value`):

```json
{
  "period": {
    "from": "2026-11-01",
    "to": "2026-11-30",
    "previousFrom": "2026-10-02",
    "previousTo": "2026-10-31",
    "granularity": "day",
    "timeZone": "Africa/Cairo",
    "comparedUntil": null
  },
  "currency": "EGP",
  "restaurantCount": 31,
  "kpis": {
    "revenue": {
      "current": 1856340.5,
      "previous": 1702110.0,
      "changePercent": 9.1
    },
    "orders": { "current": 9120, "previous": 8604, "changePercent": 6.0 },
    "averageOrder": {
      "current": 203.55,
      "previous": 197.83,
      "changePercent": 2.9
    }
  },
  "series": {
    "granularity": "day",
    "current": [{ "bucket": "2026-11-01", "orders": 301, "revenue": 61020.0 }],
    "previous": [{ "bucket": "2026-10-02", "orders": 288, "revenue": 56410.0 }],
    "byRestaurant": [
      {
        "restaurantId": "7d1c2f0e-3a5b-4c8e-9a41-0b2f6e8d9c11",
        "name": "Al Sham Restaurant",
        "nameAr": "مطعم الشام",
        "current": [{ "bucket": "2026-11-01", "orders": 12, "revenue": 3100.0 }]
      }
    ],
    "byRestaurantTruncated": false,
    "totalSelected": 2
  },
  "channels": [
    { "key": "Website", "orders": 4100, "revenue": 830000.0, "share": 45.0 }
  ],
  "orderTypes": [
    { "key": "Delivery", "orders": 4560, "revenue": 930000.0, "share": 50.0 }
  ],
  "payments": {
    "cash": { "orders": 4020, "amount": 810000.0 },
    "online": { "orders": 4750, "amount": 960000.0 },
    "other": null,
    "refunded": { "orders": 87, "amount": 15400.0 }
  },
  "platformAverage": {
    "restaurantCount": 28,
    "kpis": {
      "revenue": {
        "current": 66297.88,
        "previous": 60789.64,
        "changePercent": 9.1
      },
      "orders": { "current": 325.7, "previous": 307.3, "changePercent": 6.0 },
      "averageOrder": {
        "current": 203.55,
        "previous": 197.83,
        "changePercent": 2.9
      }
    },
    "series": {
      "current": [
        { "bucket": "2026-11-01", "orders": 10.8, "revenue": 2179.29 }
      ],
      "previous": [
        { "bucket": "2026-10-02", "orders": 10.3, "revenue": 2014.64 }
      ]
    }
  }
}
```

- `series.*.bucket`: `yyyy-MM-dd` (daily) or `yyyy-MM-ddTHH:00` (hourly). `revenue` of a `previous` point may be `null` (see `comparedUntil`).
- `period.comparedUntil`: set only when the period is **today alone** (`from = to = today`): the Cairo time of the request (`2026-11-17T13:25:00+02:00`). The previous series then holds only the buckets of yesterday **before that hour** (the client draws nulls from there). Otherwise `null`.
- `channels[].key`: `Website`, `App`, `QrTable`, `Pos`. `orderTypes[].key`: `Delivery`, `Pickup`, `DineIn`, `Takeaway`, `Other`. Unknown keys are ignored; missing keys count as 0. `share` is the percent of orders (the client recomputes the legend shares to add up to 100).
- `payments.other` is `null` or omitted when there are no such orders. `payments.refunded` counts refunded orders and amounts of the **period** (by refund processed date) and is never subtracted from `revenue`.
- `restaurantCount` (top level) = restaurants of the **selection** with sales in the period.
- `series.byRestaurant`, `byRestaurantTruncated` and `totalSelected` are **additive** and optional: sent only with 2 or more `restaurantIds` (see "Restaurant lines"). `platformAverage.kpis` and `platformAverage.series` (current **and** previous) are what the portal renders when nothing is selected, so they must always be filled (an unchanged definition: restaurants of the currency with sales greater than 0, the selected ones included).
- **Open decision: the 6-line cap.** More than 6 colour-distinct lines are unreadable, so the portal draws the top 6 by revenue and shows "Showing top 6 of N". The alternatives are a different cap (4 or 8), letting the user choose which restaurants to plot, or one stacked/total line above a threshold. Until decided the cap is 6 (`MAX_RESTAURANT_LINES` in the portal; the server applies it so the payload stays small).
- Errors: see the table below.

### 2. GET `SuperAdmin/Dashboard/RestaurantsRanking` (phase 1)

```json
{
  "restaurants": [
    {
      "restaurantId": "7d1c2f0e-3a5b-4c8e-9a41-0b2f6e8d9c11",
      "nameAr": "مطعم الشام",
      "nameEn": "Al Sham Restaurant",
      "orders": 412,
      "revenue": 98200.5,
      "averageOrder": 238.35,
      "medianAcceptSeconds": 160,
      "previousRevenue": 90100.0,
      "revenueChangePercent": 9.0
    }
  ]
}
```

- Restaurants of the selection (all of the currency when `restaurantIds` is empty) with at least one order in the period, **highest revenue first** (ties by name, then id), **at most 50** rows. Names are nullable (either or both). `medianAcceptSeconds` is `null` without accepted orders.
- The branch filter applies. The portal hides the card for exactly one selected restaurant, and when fewer than two rows come back.

### 3. GET `SuperAdmin/Dashboard/Operations` (phase 2)

```json
{
  "decided": 8800,
  "accepted": 8412,
  "rejected": 388,
  "acceptedPercent": 95.6,
  "rejectedPercent": 4.4,
  "topRejectionReasons": [{ "reason": "Too busy", "count": 190 }],
  "medianAcceptSeconds": 160,
  "medianCompleteSeconds": 1500,
  "live": { "pendingNow": 12, "awaitingCompletion": 47, "refundIssues": 2 }
}
```

- `topRejectionReasons`: at most 3, most frequent first (the portal shows the first 3 non-blank). `live.refundIssues` = refunds that failed or are uncertain and need a manual follow-up.

### 4. GET `SuperAdmin/Dashboard/Heatmap` (phase 2)

```json
{
  "days": [{ "weekday": 5, "hours": [0, 0, "... 24 integers ..."] }],
  "maxOrders": 41,
  "totalOrders": 9120
}
```

- `weekday` 0 = Sunday .. 6 = Saturday (Cairo calendar day of the order); `hours` has exactly 24 counts for Cairo hours 0..23. Counts are orders as defined for revenue. Days without orders may be omitted.

### 5. GET `SuperAdmin/Dashboard/TopItems` (phase 2)

Requires **exactly one** `restaurantId`, otherwise 400 `SuperAdmin.Dashboard.TopItemsRequireSingleRestaurant`. The portal calls it only in that case and hides the card otherwise (no error).

```json
{
  "items": [
    {
      "itemId": "9b2e1c00-...",
      "name": "Chicken shawarma",
      "nameAr": "شاورما دجاج",
      "imageUrl": null,
      "orders": 120,
      "revenue": 8400.0,
      "previousOrders": 100,
      "previousRevenue": 7000.0,
      "ordersChangePercent": 20.0
    }
  ]
}
```

- At most 5 items, most ordered first (ties by name). `orders` = orders containing the item; `revenue` = quantity x unit price. `imageUrl` is an opaque URL or `null` (the portal shows the item's initial).

## Error codes

All are `Result` failures with the code in `error.code` (status in brackets). The browser maps each to `ERRORS.<code>`.

| Code                                                   | Status | When                                                                 | Portal behaviour                                                |
| ------------------------------------------------------ | ------ | -------------------------------------------------------------------- | --------------------------------------------------------------- |
| `SuperAdmin.Range.Invalid`                             | 400    | Malformed date, or `from` after `to`                                 | Period filter shows the message, previous period is restored    |
| `SuperAdmin.Range.FutureDate`                          | 400    | `to` after today in Cairo                                            | Same                                                            |
| `SuperAdmin.Range.TooLong`                             | 400    | More than 366 days                                                   | Same                                                            |
| `SuperAdmin.Validation.Failed`                         | 400    | Malformed `currency` or ids (the field in `validationErrors[].code`) | Card error                                                      |
| `SuperAdmin.Dashboard.TooManyIds`                      | 400    | More than 200 restaurant ids or 50 branch ids                        | Card error                                                      |
| `SuperAdmin.Dashboard.BranchesRequireSingleRestaurant` | 400    | `branchIds` without exactly one restaurant                           | Branch picks are dropped and the cards reload once              |
| `SuperAdmin.Dashboard.BranchNotInRestaurant`           | 400    | A branch does not belong to the restaurant                           | Same                                                            |
| `SuperAdmin.Dashboard.CurrencyMismatch`                | 400    | A selected restaurant uses another currency than `currency`          | Those restaurants are dropped and the cards reload once         |
| `SuperAdmin.Dashboard.TopItemsRequireSingleRestaurant` | 400    | TopItems without exactly one restaurant                              | Card error (the portal does not send this call)                 |
| `Restaurant.NotFound`                                  | 404    | A selected restaurant does not exist                                 | The list is re-read, gone restaurants are dropped, cards reload |
| (empty body)                                           | 401    | No or expired token                                                  | Session ends (sign in again)                                    |
| `Forbidden` body (`{ error, permission, message }`)    | 403    | Missing `PlatformAdministration`                                     | Portal access error                                             |
| ProblemDetails                                         | 500    | Unexpected failure                                                   | Card error with its own **Try again**                           |

Mapping from the owner dashboard (`ja3an.be.system` `Dashboard/*`): `BRANCH_ACCESS_DENIED`, `BRANCH_CONTEXT_REQUIRED` and `Dashboard.NoRestaurant` do not apply (the caller is platform staff and names the restaurants), `Dashboard.InvalidPeriod` becomes the three `SuperAdmin.Range.*` codes above.

## Mock obligations

The mock (`pages/restaurants-revenue/mock`, `environment.useMocks`) reproduces this contract, not an idealised version:

- The real `Result<T>` envelope and the status table above; the validation order is: currency, ids, range, too many ids, branches need one restaurant, restaurant exists (404), failing restaurant (500), currency mismatch, branch ownership.
- **All three currencies** (EGP, USD, SAR) have restaurants with orders; a restaurant without a Currency setting counts as EGP.
- Cancelled, rejected and test orders exist and are never counted; refunds exist (some with a failed refund) and are never netted; a restaurant with zero sales, the failing restaurant (500) and an empty restaurant exist in the seed.
- A hand-checkable known day (Al Sham Restaurant, 30 days before the mock "today"): revenue 300.00 from 3 orders, one cancelled (500.00), one test (900.00), one rejected ("Too busy"), a 20.00 refund, median accept 120 s, median complete 1500 s.
- `series.byRestaurant` follows "Restaurant lines": absent for 0 or 1 selected restaurants, top 6 by revenue with `byRestaurantTruncated` / `totalSelected` for 2 or more, in all three currencies. `platformAverage` carries the KPIs and the series of both periods (the "no selection" view renders from it alone).
- `platformAverage` follows the definition above; the previous period uses the same rules; a one-day period of today is hourly with `comparedUntil` and a previous series that stops at that hour.
- `sa.mock.dashboardFail` makes every dashboard call fail (500, or a lost connection with the value `network`); the cards fail and retry independently.

## Backend work implied

1. A platform-wide read model (SQL function or rollup, Cairo day / hour buckets, currency filter, the non-cancelled order rule, refunds by processed date) for `Overview`, `RestaurantsRanking`, `Operations`, `Heatmap`, `TopItems`, with its revision and tests.
2. `series.byRestaurant` (top 6 by revenue, only with 2 or more `restaurantIds`) on the same bucket grid as `series.current`.
3. `platformAverage`: the restaurant set (sales > 0, same currency, selected ones included) must be computed on the server; the portal does not derive it.
4. Confirm: `Cache-Control: no-store`; the rejected-order rule (excluded from revenue); the median definitions; `Operations.live` scope.
