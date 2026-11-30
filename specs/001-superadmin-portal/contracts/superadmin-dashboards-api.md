# API Contract: Super Admin Dashboards (Revenue, Restaurants, Sales, Users)

**Status**: Draft v2, revised after the analysis remediation (reconciled with `backend-verification.md`; to be implemented by `ja3an.be.system`; consumed by `ja3an.fe.superadmin` HTTP services and mirrored by its mock services)

**Feature**: [spec.md](../spec.md) | **Data model**: [data-model.md](../data-model.md) | **Backend reality**: [backend-verification.md](../backend-verification.md)

Covers user stories P2 (platform revenue), P3 (restaurants sales), P4 (users) and P5 (restaurants directory, read-only). The support-request / edit-grant endpoints are in [superadmin-grants-api.md](superadmin-grants-api.md).

> **Note**: endpoint 9 (`RestaurantsSales`) is no longer used by the portal. The page became "Restaurants revenue" (`/restaurants-revenue`) and proposes five `GET SuperAdmin/Dashboard/*` endpoints instead; see [proposed/dashboard-platform.md](proposed/dashboard-platform.md) (PROPOSED - needs backend team decision). "Net sales" is no longer shown.

All 13 endpoints below (12 reads plus the read-only `RestaurantsSales` POST; `Restaurants/Search` was removed and `SuperAdmin/Lookups` added) are **new** on `origin/main` (only `SuperAdmin/GetAllRestaurants` exists today and is not used). Anything marked "backend work implied" has no counterpart in the backend yet. The full list is in the [Endpoints](#endpoints) table below.

## Conventions

- **Base URL**: `environment.APIUrl + 'SuperAdmin/<Controller>/<Action>'`. `APIUrl` already ends in `/api/`, so the full path is `api/SuperAdmin/<Controller>/<Action>`. Routes with an id segment are written `SuperAdmin/Restaurants/{id}/Details`.
- **JSON**: request and response bodies are `application/json`, camelCase property names, `null` (not omitted) for nullable response fields.
- **Enums are strings** (`"Pos"`, `"PayLater"`, `"SAT"`, ...). The backend default is integers, so this is a **backend requirement**: every enum in these DTOs carries an explicit string converter (`[JsonConverter(typeof(JsonStringEnumConverter))]`). Closed enums are listed per field.
- **Envelope**: every JSON response from the new controller (success and failure) is the real `Result<T>`:

  ```json
  {
    "value": "T",
    "isSuccess": true,
    "isFailure": false,
    "error": { "code": "string", "message": "string" },
    "validationErrors": [{ "code": "string", "message": "string" }],
    "hasValidationErrors": false
  }
  ```

  On success `error` is an empty object (`{}`, never `null`), `validationErrors` is `[]` and `value` holds the payload documented as "200 response" below (examples show the content of `value`). On failure `value` is `null` and `isFailure` is `true`. Field errors use the property name as `code`. `error.message` is a fallback only (an i18n key or localised text); the browser maps `ERRORS.<code>` i18n keys first.

  **Field error codes** (the property name used as `validationErrors[].code`; the backend must confirm the exact strings): `from`, `to`, `currency`, `restaurantIds`, `branchIds`, `userType`, `roles`, `plan`, `signedUpFrom`, `signedUpTo`, `q`, `pageNumber`, `pageSize`, `isBlocked`, `restaurantId`. The browser maps each to an `ERRORS.<code>` or field message and falls back to `error.message`.

- **Status behaviour**. The existing API is not consistent (see `backend-verification.md`, check 12). The new super-admin controller therefore maps its own error codes explicitly, and the mocks reproduce exactly this table:

  | Status | Body                                                                                                   | When                                                                                                                              |
  | ------ | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
  | 200    | `Result<T>`                                                                                            | Success (an empty result is 200, never 404)                                                                                       |
  | 304    | empty                                                                                                  | `Restaurants/Options` or `SuperAdmin/Lookups` with a matching `If-None-Match`. **Not an error**: the browser uses its cached copy |
  | 400    | `Result` (`error.code`, plus `validationErrors` for field errors)                                      | Every validation failure and every code not mapped below. File errors would also be 400 (none here).                              |
  | 401    | **empty body**                                                                                         | No token, invalid or expired token. (A 401 on login carries a Result body, but login is not in this file.)                        |
  | 403    | `{ "error": "Forbidden", "permission": "...", "message": "...", "timestamp": "..." }` (NOT a `Result`) | Token without `PlatformAdministration`                                                                                            |
  | 404    | `Result`                                                                                               | Restaurant not found                                                                                                              |
  | 409    | not used in this file                                                                                  | Reserved for the grants contract, where 409 is a **Result body** with the code in `error.code` (not ProblemDetails)               |
  | 500    | ProblemDetails                                                                                         | Unexpected failure. `detail` carries the exception message and must not be shown to users; the browser relies on the status only. |

  There is **no 413, 415 or 422** anywhere in this API. The mapping of the codes below to 400/403/404 is **backend work implied** (new `SuperAdmin` base controller or extension of `HandleFailure`).

- **Auth**: bearer token on every endpoint plus the ONE permission `PlatformAdministration` (policy `PermissionPlatformAdministration`, flag **R**), already held by SystemOwner, SystemAdmin and SystemSupport. There is no per-page or per-role difference. No `X-Branch-Id` header is sent. Login is the shared `api/User/Login`; refusing non-platform accounts is a frontend check on `roles` after login (see spec), not part of this contract.
- **Time and date formats** (exact, per field):

  | Kind                      | Format                                                                                                                                                     | Example                                                  | Fields                                                                                                   |
  | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
  | Instant                   | ISO-8601 with explicit offset. Never assume `Z`: UTC values may print as `+00:00`, Cairo values as `+02:00` / `+03:00`. Parse with an offset-aware parser. | `2026-11-28T10:15:00+02:00`, `2026-11-28T08:15:00+00:00` | `openedAt`, `closedAt`, `reviewedAt`, `lastSeenAt`, `activatedAt`, `deactivatedAt`, `signUpDate`, `asOf` |
  | Cairo business date       | `yyyy-MM-dd`, Africa/Cairo                                                                                                                                 | `2026-11-28`                                             | `from`, `to`, `points[].date`, `labels[]` (daily), `expenses[].date`, `signedUpFrom/To`                  |
  | Hour label (hourly chart) | `HH:mm`, Cairo                                                                                                                                             | `14:00`                                                  | `labels[]` when granularity is `hour`                                                                    |
  | Working-hour time         | `HH:mm`, 24-hour, branch-local                                                                                                                             | `10:00`                                                  | `workSchedule[].from/to`                                                                                 |

  Period rules: `from` and `to` are both inclusive; `from <= to`; range at most **366 days** (single day accepted, 367 rejected); `to <= today(Cairo)`. The server converts to instants at the boundary (`from` 00:00:00 Cairo, `to` 23:59:59.999 Cairo, DST-aware). "Today" is always the Cairo date. Violations: 400 `SuperAdmin.Range.Invalid` (`from > to` or malformed date), 400 `SuperAdmin.Range.TooLong` (> 366 days), 400 `SuperAdmin.Range.FutureDate` (`to` after today in Cairo).

- **Paging** (one shape for every paged endpoint: `Restaurants/List`, `Users/Search`): the **notifications shape** `{ "items": [], "pageNumber": 1, "pageSize": 10, "totalCount": 0 }`. The backend **must use this shape for the new controller and must not use `PagedResultResponce`** (`{currentPage, totalPages, ...}`). `pageNumber >= 1` (default 1, else 400 `SuperAdmin.Paging.Invalid`); the server's `pageSize` default is 10; the shared `PagingRequest` silently clamps to 100. The portal **always sends `pageSize` explicitly**, only 10, 20 or 50 (default **20** for the restaurant cards, the restaurant rows and the users table), which fit. Order is deterministic: the stated sort, then `id` ascending. A page beyond the last returns `items: []` with the real `totalCount`.
- **Localisation**: restaurant and branch names are returned as both `nameAr` and `nameEn`; the client picks by current language and falls back to the other when one is empty or `null`. Both are nullable in the database (`name_ar`, `name`), so the client also tolerates both being empty (shows a short id).
- **Money**: decimal with 2 places, JSON number. Platform revenue is in the platform currency (`currency`, `EGP`; subscription payments default to EGP). Restaurant amounts are in the restaurant's own currency (`settings.currency`, the `Currency` setting, a free string with default `EGP`). There is **no exchange-rate source**, so nothing is ever converted (see endpoint 9).
- **Restaurant identity**: the restaurant is never taken from the token. Every read names its restaurant in the route/body (the caller is platform staff, not a tenant).
- **Never returned anywhere** (blacklist, whole contract): payment provider credentials, KYC data, device tokens and token hashes, IP / MAC addresses, `networkInfo`, custom script content, raw payment provider payloads, PIN codes (`pin_code`), phone / mobile / `national_id` of users, customers' personal data. The restaurant `Details` DTO is a **whitelist**: only the fields documented below are serialised. Customers appear only as aggregate counts.
- **Wording**: no field, label or code uses the word "profit". The net amount is called `netSales`.
- **Caching**: responses carry `Cache-Control: no-store` except `Restaurants/Options` and `SuperAdmin/Lookups` (strong ETag, revalidated with `If-None-Match`; a 304 means "use the cached copy", never an error). Both ETag/304 and `no-store` are backend work implied.
- **Opaque URLs**: every `logoUrl` is an opaque string. The browser never parses, appends to, strips or rewrites it (a presigned URL carries a signature, so any change breaks it). After a logo change it uses the new URL from the edit response or refetches the section.
- **Text matching (`q`)** for `Restaurants/List` and `Users/Search` (server side): **contains**, case-insensitive, after trimming (max 100 chars; whitespace-only = no filter). Arabic normalisation is applied to the stored names and to `q`: remove tashkeel and tatweel, fold alef variants (`أ إ آ` to `ا`), `ى` to `ي`, `ة` to `ه`, collapse whitespace; Latin: invariant lower-case. The portal's search over `Restaurants/Options` (the page 2 search box and the restaurant filters) runs **in the browser** with a client helper that implements the **same algorithm**, so both sides agree.
- **`X-Skip-Success-Message`**: a client hint header to suppress the success toast; the server ignores it.
- **No `Idempotency-Key`** anywhere in this contract (all endpoints are reads).

### Mock obligations

The mock services (`environment.useMocks`) must reproduce this contract exactly, not an idealised version:

- The real `Result<T>` envelope, including `error: {}` on success and `hasValidationErrors`.
- The status table above: 401 with an empty body, 403 with the `{error, permission, message, timestamp}` body (not a `Result`), 404 and 400 with a `Result`, 304 with an empty body for `Options`, 500 as ProblemDetails. No 413/415/422/409 from this file.
- The paging shape `{items, pageNumber, pageSize, totalCount}`.
- Offset-bearing instants (mix `+00:00` and `+02:00`), Cairo `yyyy-MM-dd` dates, string enums, nullable fields (`signUpDate`, names, `closingCash`) really `null` in some rows.
- A slow `Users/PlanSummary` and slow plan-filtered `Users/Search` (simulate a multi-second delay and a failure case; the portal uses a long timeout for both) so the independent-loading UI is exercised.
- `Restaurants/Options` returns **all** restaurants including at least one inactive and at least one non-EGP restaurant, and supports `If-None-Match` with a 304. `SuperAdmin/Lookups` returns the real seed values from [data-model.md, Lookups (seed values)](../data-model.md#lookups-seed-values) with the same ETag/304 behaviour.
- Revenue is computed **per payment** (`subtotal = Round(amount / 1.14)`, `tax_amount = amount - subtotal`) and summed, never as a rounding of the total; the seed includes payments whose per-payment rounding differs from rounding their sum (three payments of 10.00 incl.: 8.77 each, sum 26.31, VAT 3.69; `Round(30 / 1.14)` would be 26.32).
- The sales seed includes cancelled and test orders (excluded from sales) and several restaurants in the default currency plus at least one other; `RestaurantsSales.totals` and `restaurantCount` follow the rules of endpoint 9. `SuperAdmin/Lookups` returns `cuisines` sorted by `nameEn` ascending (the mock sorts).
- The 5-minute subscription cache behaviour is not mocked beyond the `asOf` field.

## Permission

| Name                     | Policy                             | Held by                                                                 | Notes                                                                                                                                       |
| ------------------------ | ---------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `PlatformAdministration` | `PermissionPlatformAdministration` | SystemOwner, SystemAdmin, SystemSupport (`Epic2PermissionMatrixSeeder`) | Required by every endpoint (flag R). Restaurant users and customers never hold it. `AccessSuperAdminPortal` does not exist and is not used. |

## Endpoints

| #   | Method and path                              | Flags | Purpose                                                                  |
| --- | -------------------------------------------- | ----- | ------------------------------------------------------------------------ |
| 1   | GET `SuperAdmin/Revenue/Summary`             | R     | Platform revenue figures for a period                                    |
| 2   | GET `SuperAdmin/Revenue/Series`              | R     | Revenue over time and by payment type                                    |
| 3   | GET `SuperAdmin/Restaurants/Options`         | R     | All restaurants (active and inactive) for client-side search and filters |
| 4   | GET `SuperAdmin/Lookups`                     | R     | Cuisine, price-range and business-type lists                             |
| 5   | GET `SuperAdmin/Restaurants/List`            | R     | Paged restaurants directory (cards / rows)                               |
| 6   | GET `SuperAdmin/Restaurants/{id}/Branches`   | R     | Branches of one restaurant (branch filter)                               |
| 7   | GET `SuperAdmin/Restaurants/{id}/Details`    | R     | Read-only restaurant details (whitelist DTO)                             |
| 8   | GET `SuperAdmin/Restaurants/{id}/Financials` | R     | Shifts and expenses of one restaurant for a period                       |
| 9   | POST `SuperAdmin/Dashboard/RestaurantsSales` | R     | Sales and net sales chart data across restaurants                        |
| 10  | GET `SuperAdmin/Users/Summary`               | R     | User counts and sign-up figures                                          |
| 11  | GET `SuperAdmin/Users/PlanSummary`           | R     | Paid / free restaurant users (Kill Bill, slow path)                      |
| 12  | GET `SuperAdmin/Users/SignUps`               | R     | New sign-ups over time                                                   |
| 13  | GET `SuperAdmin/Users/Search`                | R     | Paged users table (never customers)                                      |

---

### 1. GET `SuperAdmin/Revenue/Summary` (R)

Ja3an's own income for a period. Source: `subscription_payments`. Only payments with status Paid (2) count, by `paid_at` converted to the Cairo date. Failed attempts appear only in `failedPaymentAttempts`. All money figures are sums of **stored per-payment values** (below). Refunds and net income are **not** part of this release (see "Deferred").

| Part         | Type         | Rule                                                          |
| ------------ | ------------ | ------------------------------------------------------------- |
| query `from` | `yyyy-MM-dd` | Required. Cairo date, inclusive.                              |
| query `to`   | `yyyy-MM-dd` | Required. Cairo date, inclusive. Period rules in Conventions. |

**200 response**:

```json
{
  "from": "2026-10-30",
  "to": "2026-11-28",
  "currency": "EGP",
  "totalInclVat": 1140.0,
  "totalExclVat": 1000.0,
  "vatAmount": 140.0,
  "payingRestaurants": 12,
  "failedPaymentAttempts": 3
}
```

- `totalInclVat`: `SUM(amount)` (gross, 14% VAT included).
- `totalExclVat`: `SUM(subtotal)` over the same rows; each row stores `subtotal = Round(amount / 1.14)` (per-payment rounding), so it equals the sum of the series points exactly and is **not** `Round(totalInclVat / 1.14)`.
- `vatAmount`: `SUM(tax_amount)` over the same rows (`tax_amount = amount - subtotal` per row). Informational (VAT is not Ja3an's money). `totalInclVat = totalExclVat + vatAmount` always.
- Example (three Paid payments of 10.00 incl.): each row `subtotal` 8.77, `tax_amount` 1.23, so `totalInclVat` 30.00, `totalExclVat` 26.31, `vatAmount` 3.69 (a rounding of the total, `Round(30 / 1.14)`, would give 26.32 and is wrong).
- `payingRestaurants`: `COUNT(DISTINCT restaurant_id)` over Paid rows with `amount > 0` (zero-amount "free start" rows are also Paid in the ledger and must not count as paying).
- `failedPaymentAttempts`: count of rows in `subscription_payment_sessions` with status Failed (4) in the period. The ledger has one row per invoice, so attempts are not in `subscription_payments`. The session date column used for the period is chosen by the backend and documented in the implementation (open question).
- `currency`: `EGP` (subscription payments default to it; a multi-currency ledger is not verified).
- A period with no payments returns all zeros (200, not 404).
- Errors: 400 `SuperAdmin.Range.*`; 401; 403.

---

### 2. GET `SuperAdmin/Revenue/Series` (R)

Time series for the revenue-over-time chart (two lines) and the revenue-by-payment-type chart.

| Part         | Type         | Rule      |
| ------------ | ------------ | --------- |
| query `from` | `yyyy-MM-dd` | Required. |
| query `to`   | `yyyy-MM-dd` | Required. |

**200 response**:

```json
{
  "granularity": "day",
  "currency": "EGP",
  "points": [
    {
      "date": "2026-11-27",
      "inclVat": 228.0,
      "exclVat": 200.0,
      "byPaymentType": {
        "newSubscription": 120.0,
        "renewal": 50.0,
        "planChange": 10.0,
        "addOn": 20.0
      }
    }
  ],
  "paymentTypeTotals": {
    "newSubscription": 700.0,
    "renewal": 200.0,
    "planChange": 40.0,
    "addOn": 60.0
  }
}
```

- `granularity` (enum `day` | `week` | `month`) is chosen by the server from the inclusive day count: `<= 31` days `"day"`, `<= 120` days `"week"`, otherwise `"month"`. The client never sends it. (This chart never returns hourly buckets.)
- `points[].date`: Cairo bucket start (`yyyy-MM-dd`) of `paid_at`. `day`: the day. `week`: the Saturday starting the Cairo week (first bucket clamped to `from`). `month`: the first of the month (first bucket clamped to `from`). Last bucket clamped to `to`. Points are **zero-filled**, ascending.
- `inclVat` / `exclVat`: as Summary, per bucket (`SUM(amount)` / `SUM(subtotal)` of the stored per-payment values, never a rounding of the bucket total); the sum of all `exclVat` equals `Summary.totalExclVat` and the sum of all `inclVat` equals `Summary.totalInclVat`.
- `byPaymentType` splits the bucket's `exclVat` by `payment_type`: `newSubscription` (NewSubscription=1), `renewal` (Renewal=2), `planChange` (PlanChange=3, upgrades), `addOn` (Addon=4, which includes Connect branch add-ons). The four values sum to `exclVat` for every point.
- `paymentTypeTotals`: sum of `byPaymentType` over the range (VAT-exclusive basis); each value equals the sum of that key over the points.
- The split is by **payment type**, not by product: the product (Ja3an vs Ja3an Connect) is not stored per payment.
- Errors as endpoint 1.

### Deferred: refunds / net income, product split

Both are out of this release and pending a team decision, because the backend cannot supply them:

- **Refunds and net income**: subscription refunds to restaurants are not stored (`Refunded` is never written; adjustments and immediate cancellations write `WrittenOff`). The order-refund tables belong to restaurants' own money. If decided later: a stored refund model with a VAT basis and Kill Bill refund-event handling, then add `refunds` and `netIncome` (`totalExclVat - refunds`) to Summary (additive, non-breaking).
- **Product split (Ja3an / Ja3an Connect)**: needs a product column on the ledger filled from Kill Bill, or a live lookup per payment. If added later it is an additive `byProduct` block.

---

### 3. GET `SuperAdmin/Restaurants/Options` (R)

**Every restaurant, active and inactive**, for the client-side search box of page 2 and the restaurant filters (page 3 users table, page 2 selection). No paging. This replaces the removed `Restaurants/Search` endpoint: the browser searches this list locally (same Arabic normalisation as the server, see Conventions, "Text matching"), so there is no per-keystroke request. Inactive restaurants appear in both the search and the filters and are labelled "inactive" by the UI.

| Part                   | Type   | Rule                                   |
| ---------------------- | ------ | -------------------------------------- |
| header `If-None-Match` | string | Optional. ETag of a previous response. |

**200 response** (`RestaurantOption`):

```json
[
  {
    "id": "7d1c2f0e-3a5b-4c8e-9a41-0b2f6e8d9c11",
    "nameAr": "مطعم الشام",
    "nameEn": "Al Sham Restaurant",
    "isActive": true,
    "currency": "EGP",
    "branchCount": 3
  }
]
```

- Returns **every restaurant** (`restaurants.is_active` true or false) with no cap in code. The assumption that this is at most 200 rows is **unverified**; if the platform grows beyond that, the contract needs paging.
- `isActive`: `restaurants.is_active` (non-null bool).
- Order: normalised `nameEn` (falling back to `nameAr`) ascending, then `id`.
- `branchCount`: count of `restaurants_branches` (`>= 0`); the client shows the branch filter only when exactly one restaurant is selected and its `branchCount > 0`.
- `currency`: the restaurant's `Currency` setting, a free string (default `EGP`). The client normalises it to upper case and accepts it only if it matches `^[A-Z]{3}$`; anything else is shown as the raw code and never offered as a selectable currency group beyond its raw label. Page 2 offers only restaurants matching the selected currency.
- **Caching / 304**: strong `ETag`; a matching `If-None-Match` returns **304** with an empty body. The browser treats 304 as **"use the cached list"** (it keeps the last 200 body and its ETag for the session); it is not an error and shows no message. A 304 for a client that holds no cached copy cannot happen (it sends no `If-None-Match` then). Backend work implied.
- Errors: 401; 403.

---

### 4. GET `SuperAdmin/Lookups` (R)

The lists the Basics edit form and the details view need to label and offer codes: cuisines, price ranges and business types. **Read-only reference data**, loaded once per session. The real seed values are in [data-model.md, Lookups (seed values)](../data-model.md#lookups-seed-values) (21 cuisines, 4 price ranges, 4 business types); the mocks use exactly those.

| Part                   | Type   | Rule                                   |
| ---------------------- | ------ | -------------------------------------- |
| header `If-None-Match` | string | Optional. ETag of a previous response. |

**200 response**:

```json
{
  "cuisines": [
    { "code": "EGYPTIAN", "nameAr": "مصري", "nameEn": "Egyptian" },
    { "code": "LEBANESE", "nameAr": "لبناني", "nameEn": "Lebanese" }
  ],
  "priceRanges": [
    { "code": "$", "nameAr": "رخيص", "nameEn": "Cheap" },
    { "code": "$$", "nameAr": "متوسط", "nameEn": "Moderate" }
  ],
  "businessTypes": [
    { "code": "Restaurant", "nameAr": "مطعم", "nameEn": "Restaurant" }
  ]
}
```

- Every item is `{ code, nameAr, nameEn }` (all non-null strings). `code` is the stable key sent and received everywhere (`basics.cuisine`, `basics.priceRange`, `basics.businessType`); the names are display labels only. `nameEn` is `name`, `nameAr` is `name_ar` of the lookup row.
- Order: `priceRanges` from cheapest to most expensive (`$` .. `$$$$`); `businessTypes` in seed order; `cuisines` **sorted by `nameEn` ascending** (the seed table in the data model is in seed order; the endpoint and the mock sort). Only active lookup rows are returned.
- **Permission**: `PlatformAdministration` (flag R), the same as every endpoint here.
- **Status behaviour**: 200, 304 (matching `If-None-Match`, "use the cached copy", not an error), 401 (empty body), 403 (permission-denial body). No 400/404/409 exist for this endpoint. A 500 is ProblemDetails as elsewhere.
- **Caching**: strong `ETag`, revalidated with `If-None-Match`; no `no-store` (it is reference data). The browser loads it once per session, keeps it in memory and **falls back to the raw code** as the label when a code is not in the response (for example a legacy code on an old restaurant).
- The browser builds a code-to-label map from this response (current language first, other language as fallback) and uses the same lists for the Basics dropdowns (`cuisine`, `priceRange`); `businessType` is shown read-only. A request is valid only when the codes it sends come from this response (grants contract, endpoint 8).
- **Backend work implied**: the endpoint itself (new), reading the `cuisines` table and the `PriceRange` / `BusinessType` lookup lists (`lookup_details`), with an ETag over the combined content.
- Errors: 401; 403.

---

### 5. GET `SuperAdmin/Restaurants/List` (R)

Paged directory for page 4 (card and row views share this data).

| Part               | Type   | Rule                                                                                                  |
| ------------------ | ------ | ----------------------------------------------------------------------------------------------------- |
| query `q`          | string | Optional, trimmed, max 100 chars. Text matching in Conventions. Blank or whitespace-only = no filter. |
| query `pageNumber` | int    | Optional, default 1.                                                                                  |
| query `pageSize`   | int    | Optional, default 10 (portal sends 10, 20 or 50).                                                     |

**200 response**:

```json
{
  "items": [
    {
      "id": "7d1c2f0e-3a5b-4c8e-9a41-0b2f6e8d9c11",
      "nameAr": "مطعم الشام",
      "nameEn": "Al Sham Restaurant",
      "logoUrl": "https://api.ja3an.com/api/public/restaurants/7d1c2f0e-3a5b-4c8e-9a41-0b2f6e8d9c11/logo",
      "planNameAr": "جعان",
      "planNameEn": "Ja3an",
      "isPaid": true,
      "isActive": true,
      "branchCount": 3
    }
  ],
  "pageNumber": 1,
  "pageSize": 10,
  "totalCount": 57
}
```

- Order: normalised `nameEn` (fallback `nameAr`) ascending, then `id`. `totalCount` is the count after `q`.
- **Plan**: the plan is not in the database; `planNameAr/En` are the **product** names read from Kill Bill via the existing subscription lookup and its 5-minute cache: `Ja3an` / `جعان` or `Ja3an Connect` / `جعان كونكت`. `isPaid` is the paid/free state from the same lookup. A restaurant without a subscription: both names `null`, `isPaid` false. Only the restaurants on the requested page are looked up (at most one page of lookups per call).
- **`logoUrl`**: absolute URL or `null` (client shows a placeholder). The backend returns the **permanent public redirect** `{PaymentSettings:ApiBaseUrl}/api/public/restaurants/{id}/logo` (anonymous, never expires). If the backend instead returns the **presigned** MinIO URL (valid 1 hour), the client treats it as expiring: it reloads the list (or re-requests the item) when an image fails to load and on the next page load, and never stores the URL beyond the session. The URL is **opaque and never modified** (no appended query, see Conventions); after a logo change the client uses the new URL from the edit response or refetches.
- `isActive`: `restaurants.is_active`.
- Errors: 400 `SuperAdmin.Paging.Invalid`, `SuperAdmin.Validation.Failed`; 401; 403.

---

### 6. GET `SuperAdmin/Restaurants/{id}/Branches` (R)

Branches of one restaurant, used by the branch filter of page 2 (shown only when exactly one restaurant is selected).

| Part      | Type | Rule           |
| --------- | ---- | -------------- |
| path `id` | GUID | Restaurant id. |

**200 response**:

```json
[
  {
    "id": "a1f0c9d2-5b7e-4d3a-8c61-2e9f4b7a0d55",
    "nameAr": "فرع المعادي",
    "nameEn": "Maadi branch"
  }
]
```

- `nameAr` = `name_ar`, `nameEn` = `name`. Order: normalised name ascending, then `id`. Restaurant without branches: `[]` (200).
- Errors: 404 `Restaurant.NotFound` (new, mapped to 404); 401; 403.

---

### 7. GET `SuperAdmin/Restaurants/{id}/Details` (R)

Whole read-only detail page of one restaurant. The same section shapes are returned by the edit endpoints of the grants contract (`basics`, a `branch`, `settings`, a `device`); the grants contract must follow this shape. Shifts and expenses are NOT here (endpoint 8). Source for the read: new endpoint (the existing `GET Restaurant/Admin/GetRestaurantById/{id}` is not sufficient).

| Part      | Type | Rule           |
| --------- | ---- | -------------- |
| path `id` | GUID | Restaurant id. |

**200 response**:

```json
{
  "id": "7d1c2f0e-3a5b-4c8e-9a41-0b2f6e8d9c11",
  "isActive": true,
  "basics": {
    "nameAr": "مطعم الشام",
    "nameEn": "Al Sham Restaurant",
    "descriptionAr": "مأكولات شامية أصيلة",
    "descriptionEn": "Authentic Levantine food",
    "logoUrl": "https://api.ja3an.com/api/public/restaurants/7d1c2f0e-3a5b-4c8e-9a41-0b2f6e8d9c11/logo",
    "callCenterNumber": "+20237000000",
    "domain": "alsham.com",
    "subdomain": "alsham",
    "cuisine": "LEBANESE",
    "priceRange": "$$",
    "businessType": "Restaurant",
    "facebook": "https://facebook.com/alsham",
    "instagram": "https://instagram.com/alsham",
    "x": null,
    "youtube": null,
    "snapchat": null,
    "tiktok": null,
    "orderingSettings": {
      "offersDelivery": true,
      "offersPickup": true,
      "paymentTiming": "PayLater",
      "payFirstHoldMinutes": 30
    }
  },
  "settings": {
    "currency": "EGP",
    "enableTax": true,
    "taxRatePercent": 14,
    "enableOnlinePayment": true,
    "enableCashOnDelivery": true,
    "restaurantUnderConstruction": false
  },
  "branches": [
    {
      "id": "a1f0c9d2-5b7e-4d3a-8c61-2e9f4b7a0d55",
      "nameAr": "فرع المعادي",
      "name": "Maadi branch",
      "address": "12 Road 9, Maadi, Cairo",
      "addressAr": "12 شارع 9، المعادي، القاهرة",
      "phoneNumber": "+201001234567",
      "alternativePhoneNumber": null,
      "cityName": "Maadi",
      "cityNameAr": "المعادي",
      "governerateName": "Cairo",
      "governerateNameAr": "القاهرة",
      "countryName": "Egypt",
      "countryNameAr": "مصر",
      "isMain": true,
      "isDisabled": false,
      "isOnlineOrderingDisabled": false,
      "isPickupDisabled": false,
      "isDeliveryDisabled": false,
      "isBusy": false,
      "latitude": 29.9602,
      "longitude": 31.2569,
      "workSchedule": [
        { "day": "SAT", "from": "10:00", "to": "23:00", "is24Hours": false },
        { "day": "SUN", "from": "10:00", "to": "23:00", "is24Hours": false },
        { "day": "MON", "from": "10:00", "to": "02:00", "is24Hours": false },
        { "day": "TUE", "from": null, "to": null, "is24Hours": true },
        { "day": "WED", "from": "10:00", "to": "23:00", "is24Hours": false },
        { "day": "THU", "from": "10:00", "to": "23:00", "is24Hours": false },
        { "day": "FRI", "from": null, "to": null, "is24Hours": false }
      ],
      "delivery": {
        "enableDeliveryAmountService": true,
        "deliveryServiceAmount": 20.0,
        "maximumDeliveryDistance": 8000
      },
      "deliveryZones": [
        {
          "id": "e5d4c3b2-a190-4f8e-b7c6-5d4e3f2a1b09",
          "name": "Old Maadi",
          "isExcluded": false,
          "coordinates": [
            { "latitude": 29.97, "longitude": 31.25 },
            { "latitude": 29.97, "longitude": 31.27 },
            { "latitude": 29.95, "longitude": 31.26 }
          ]
        }
      ]
    }
  ],
  "currentPlan": {
    "productNameAr": "جعان",
    "productNameEn": "Ja3an",
    "isPaid": true
  },
  "menuCounts": { "items": 84, "categories": 9 },
  "devices": [
    {
      "id": "f6e5d4c3-b2a1-4098-8d7c-6e5f4a3b2c10",
      "name": "Cashier 1",
      "appType": "Pos",
      "deviceType": "Mobile",
      "model": "SM-T505",
      "os": "Android",
      "osVersion": "13",
      "appVersion": "2.4.1",
      "lastSeenAt": "2026-11-28T10:40:12+02:00",
      "isActive": true,
      "activatedAt": "2026-09-01T09:00:00+02:00",
      "deactivatedAt": null
    }
  ]
}
```

Field rules:

- **basics**
  - `nameAr` / `nameEn` (`name_ar` / `name`) and `descriptionAr` / `descriptionEn` (`description_ar` / `description`) are nullable. No length rule is enforced by the backend today (limits are edit-contract concerns).
  - `logoUrl`: nullable absolute URL, same rules as endpoint 5 (opaque, never modified). There is **no image gallery**.
  - `callCenterNumber`: nullable string (`call_center_number`). The stored value may be **legacy** (for example a short hotline such as `19999`, which does not satisfy the edit rule `+` and 7..16 digits). The read returns it as stored; the edit contract only validates values the user changed (grants contract, endpoint 8).
  - `domain` (`full_domain`), `subdomain` (`sub_domain`): nullable, **read-only for the portal always**.
  - `cuisine`: nullable code from `cuisines.code` (e.g. `EGYPTIAN`, `LEBANESE`; 21 seeded). `businessType`: nullable lookup code, one of `Restaurant`, `CloudKitchen`, `Individual`, `Cafe`; **read-only** (no update endpoint exists in the backend). `priceRange`: nullable code, one of `$`, `$$`, `$$$`, `$$$$` (Cheap, Moderate, Expensive, Luxury); there is no integer 1..4. The labels and the full lists come from `SuperAdmin/Lookups` (endpoint 4; seed values in data-model.md); a code missing from it is shown raw.
  - Social links: six named nullable string fields `facebook`, `instagram`, `x` (backend column `twitter`), `youtube`, `snapchat`, `tiktok`. No WhatsApp, no Website. The backend does not validate URLs.
  - `orderingSettings`: `offersDelivery`, `offersPickup` (bool), `paymentTiming` (enum `PayLater` | `PayFirst`; `PayLater` sends orders to the kitchen before payment, `PayFirst` holds them until paid), `payFirstHoldMinutes` (int, 5..240, default 30). There is no dine-in, accepting-orders, scheduled-orders or preparation-time field.
- **settings** (from `user_settings`): `currency` (free string, default `EGP`), `enableTax` (bool), `taxRatePercent` (always `14`, **read-only**: forced on every write; tax is always inside the price, there is no "tax included" field), `enableOnlinePayment` (`EnableOnlinePayment`), `enableCashOnDelivery` (`EnableCahsOnDelivery`, misspelled in the backend key only), `restaurantUnderConstruction` (stops web orders). A missing key reads as the backend default.
- **branches[]** (the same shape is used by the grants edit endpoints):
  - Info: `nameAr`, `name`, `address`, `addressAr`, `phoneNumber`, `alternativePhoneNumber` (all nullable except ids). City / governorate / country names are derived from lookups.
  - Flags: `isMain`, `isDisabled`, `isOnlineOrderingDisabled`, `isPickupDisabled`, `isDeliveryDisabled`, `isBusy` (all non-null bool). The portal treats city/governorate/country, `isMain` and `isDisabled` as read-only even though the backend allows writing them.
  - `latitude`, `longitude`: nullable numbers (`double?`), `null` when never set.
  - `workSchedule`: always **7 rows**, in the fixed order `SAT, SUN, MON, TUE, WED, THU, FRI` (backend maps the day GUIDs `a569e9a8-683e-455e-9b9d-00000000000N`, N=1..7, to these codes and fills absent days as closed). `from` / `to`: `HH:mm` or `null`. **Closed** = `from` and `to` both `null` with `is24Hours` false. `is24Hours` true = open all day (times `null`). **Overnight** = `from > to` (closes after midnight). Day code enum is closed: `SAT SUN MON TUE WED THU FRI`.
  - `delivery`: `enableDeliveryAmountService` (bool), `deliveryServiceAmount` (**non-nullable**, restaurant currency, `0` when off), `maximumDeliveryDistance` (**non-nullable**, in **metres**, default 20000; the portal shows kilometres). The unit is an **open question**: the code does not document it and the default suggests metres.
  - `deliveryZones[]`: **view-only** polygons `{ id, name, isExcluded, coordinates }`; `coordinates` is `[{latitude, longitude}]` (closed implicitly, 3 or more vertices, inside Egypt). There is **one main (non-excluded) zone per branch**; excluded areas are separate rows (holes), and `mainZoneId` is not exposed (always null in the backend). `name` is not verified as a stored column (backend work implied: confirm, else drop). Zones carry no fee, minimum order or radius. No zone endpoints are editable in this release.
- **currentPlan**: `{ productNameAr, productNameEn, isPaid }` from the Kill Bill lookup (product names `Ja3an` / `جعان`, `Ja3an Connect` / `جعان كونكت`); `null` when the restaurant has no subscription. There are **no plan limits** (no `limits` object).
- **menuCounts**: `{items, categories}` counts of `items` and `categories` (the active/deleted filters are unverified; backend work implied: define and document).
- **devices[]**: `appType` (enum `Pos` | `Kds`), `deviceType` (enum `Mobile` | `Pc`; no Tablet / Printer / Other), `model` (`device_model`), `os` (`device_os`), `osVersion`, `appVersion` (all nullable), `lastSeenAt` (nullable instant), `activatedAt`, `deactivatedAt` (nullable instants), `isActive` **derived** (`device_token_hash` is present and not cleared), not the `is_active` column (deactivation clears the hash and sets `deactivated_at`). **Never serialised**: MAC, IP, `networkInfo`, token hash, device tokens.
- **Explicitly NOT in the DTO**: dine-in / accepting-orders / scheduled-orders flags, image gallery, WhatsApp / Website links, plan limits, `activeGrantId` (no grant entity yet; the grants contract owns that link), payment provider credentials, KYC data, custom script content, PIN codes, customers' personal data, menu items/prices, shifts, expenses, orders.
- Errors: 404 `Restaurant.NotFound`; 401; 403.

---

### 8. GET `SuperAdmin/Restaurants/{id}/Financials` (R)

Read-only shifts and recorded expenses of one restaurant for a period (the "Shifts and expenses" section of page 4, with its own period filter). Never editable by the portal.

| Part         | Type         | Rule           |
| ------------ | ------------ | -------------- |
| path `id`    | GUID         | Restaurant id. |
| query `from` | `yyyy-MM-dd` | Required.      |
| query `to`   | `yyyy-MM-dd` | Required.      |

**200 response**:

```json
{
  "from": "2026-10-30",
  "to": "2026-11-28",
  "currency": "EGP",
  "shifts": [
    {
      "id": "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
      "branchId": "a1f0c9d2-5b7e-4d3a-8c61-2e9f4b7a0d55",
      "branchNameAr": "فرع المعادي",
      "branchNameEn": "Maadi branch",
      "status": "Closed",
      "openedByName": "Mona Hassan",
      "openedAt": "2026-11-27T09:00:00+02:00",
      "closedAt": "2026-11-27T17:05:00+02:00",
      "openingCash": 500.0,
      "closingCash": 3120.5,
      "expectedCash": 3340.5,
      "difference": -220.0,
      "differenceNote": "Short in change",
      "cashSales": 2400.5,
      "nonCashSales": 4100.0,
      "reviewedByName": "Omar Ali",
      "reviewedAt": "2026-11-27T18:00:00+02:00"
    }
  ],
  "expenses": [
    {
      "id": "1b2c3d4e-5f6a-4b7c-9d8e-0f1a2b3c4d5e",
      "date": "2026-11-26",
      "categoryName": "Supplies",
      "amount": 350.0,
      "notes": "Packaging"
    }
  ],
  "totals": { "shiftCount": 1, "totalSales": 6500.5, "expensesTotal": 350.0 },
  "isTruncated": false
}
```

- Money is in the **restaurant currency** (`currency` = the restaurant's `Currency` setting).
- A shift belongs to the period when **the Cairo date of `openedAt`** (`open_datetime`) is in `[from, to]` (a shift opened on `to` and closed after midnight is in; one opened before `from` and closed inside the range is out). An expense belongs when its `date` is in the range.
- `status`: enum `Open` | `Closed` | `PendingApproval` (backend `Open=1, Close=2, PendingApproval=3`; the wire value for 2 is `Closed`).
- `branchId` and branch names are nullable only defensively (`branch_id` is non-null in the database). `openedByName`: `user.full_name` of `shifts.user_id` (the opener). **There is no `closedBy`** (the backend has no closer column). `reviewedByName` / `reviewedAt`: from `reviewed_by_user_id` / `reviewed_at`, `null` when not reviewed. No user ids, phone or email, no PIN, no device identifiers. The review note is not exposed.
- **Open shift**: `closedAt`, `closingCash`, `expectedCash`, `difference` are `null` while the shift is `Open` (`expected_cash` is frozen at close); `differenceNote` and the review fields are `null` too. The browser shows a dash for each null and never computes a value for them. `difference` is the **stored** value = counted - expected (negative = shortage); expected = opening + cash sales + cash in - cash out - expenses - cash refunds. The portal shows it as stored and never recomputes. `differenceNote`: nullable.
- `cashSales` / `nonCashSales` are **not stored**; they are derived by the backend with `ShiftCashService` (the same computation the shift close uses). For an open shift they are the values so far. Backend work implied: an endpoint-level batch use of that service.
- `expenses[]`: `date` is the Cairo `yyyy-MM-dd` of `created_date` (there is no date column); `categoryName` is `expenses_category.name` (nullable FK, no code; Arabic name not exposed here); `notes` nullable. Receipt image is not exposed.
- `totals.expensesTotal` = sum of `expenses[].amount`; `totals.totalSales` = sum over shifts of `cashSales + nonCashSales`; `totals.shiftCount` = number of shifts in range.
- Order: shifts by `openedAt` descending then `id`; expenses by `date` descending then `id`. At most 1000 shifts and 1000 expenses are returned; when more exist the newest are returned and `isTruncated` is `true`. **`totals` always cover the whole range, not just the returned rows**, so when `isTruncated` is true the totals can exceed the sum of the listed rows (the UI says so). Backend work implied: the cap and the truncation flag.
- Empty sections are `[]` with zero totals (200).
- Errors: 404 `Restaurant.NotFound`; 400 `SuperAdmin.Range.*`; 401; 403.

---

### 9. POST `SuperAdmin/Dashboard/RestaurantsSales` (R)

Data for the Sales chart and the Net sales chart of page 2, plus the totals. It is a **read-only POST** (nothing is changed or stored): `restaurantIds` may hold up to 200 ids, which does not fit safely in a query string. Repeating it is always safe. This is a **new platform-wide Postgres function** (all existing `ja3an_dashboard_*` functions are single-restaurant).

| Part                 | Type         | Rule                                                                                                                                                                                                                                                    |
| -------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| body `from`          | `yyyy-MM-dd` | Required. Range rules in Conventions.                                                                                                                                                                                                                   |
| body `to`            | `yyyy-MM-dd` | Required.                                                                                                                                                                                                                                               |
| body `currency`      | string       | Optional, default `EGP`. 3 upper-case letters, else 400 `SuperAdmin.Validation.Failed`. **Only restaurants whose `Currency` setting equals it are included; amounts are never converted.**                                                              |
| body `restaurantIds` | GUID[]       | Required (may be `[]` = all restaurants of that currency). Max 200, no duplicates, each must exist else 404 `Restaurant.NotFound`. An id whose currency differs from `currency` is 400 `SuperAdmin.Dashboard.CurrencyMismatch`.                         |
| body `branchIds`     | GUID[]       | Required (may be `[]`). Max 50. Only valid when `restaurantIds` has **exactly one** id, else 400 `SuperAdmin.Dashboard.BranchesRequireSingleRestaurant`. Every id must belong to that restaurant else 400 `SuperAdmin.Dashboard.BranchNotInRestaurant`. |

Request example:

```json
{
  "from": "2026-10-30",
  "to": "2026-11-28",
  "currency": "EGP",
  "restaurantIds": ["7d1c2f0e-3a5b-4c8e-9a41-0b2f6e8d9c11"],
  "branchIds": ["a1f0c9d2-5b7e-4d3a-8c61-2e9f4b7a0d55"]
}
```

**200 response**:

```json
{
  "currency": "EGP",
  "granularity": "day",
  "labels": ["2026-10-30", "2026-10-31", "2026-11-01"],
  "series": [
    {
      "key": "restaurant:7d1c2f0e-3a5b-4c8e-9a41-0b2f6e8d9c11",
      "kind": "restaurant",
      "restaurantId": "7d1c2f0e-3a5b-4c8e-9a41-0b2f6e8d9c11",
      "nameAr": "مطعم الشام",
      "nameEn": "Al Sham Restaurant",
      "salesPoints": [1200.0, 0.0, 980.5],
      "netSalesPoints": [1000.0, 0.0, 800.5],
      "totalSales": 2180.5,
      "totalNetSales": 1800.5
    },
    {
      "key": "average",
      "kind": "average",
      "restaurantId": null,
      "nameAr": null,
      "nameEn": null,
      "salesPoints": [310.25, 120.0, 290.0],
      "netSalesPoints": [250.0, 90.0, 240.0],
      "totalSales": 720.25,
      "totalNetSales": 580.0
    }
  ],
  "averageOf": 17,
  "totals": { "sales": 15600.0, "netSales": 12480.0, "restaurantCount": 23 }
}
```

Field rules:

- **Definitions** (the same as the restaurant dashboard, `ja3an_dashboard_scope_orders`):
  - **Sales** = every order that is **not cancelled** (`orders.status_id <> 8f5a0f3e-9c51-4bf2-9827-00000000001f`), excluding test orders (`is_test_order`), deleted or inactive rows and abandoned online checkouts. It therefore includes Pending, Approved, Accepted, Preparing, Ready and OutForDelivery orders, not only completed ones. The older `get_*_box` functions use the wrong GUID (`3ce22c9a-...-000000000002`, an order-item status) and must not be reused (see Backend work).
  - **Net sales** = sales - refunds - expenses, each by its own Cairo day. Refund: `refund_item.amount` by `refund.processed_date`, falling back to `created_date`. Expense: `expenses.amount` by `created_date` (Cairo). Net sales may be negative.
- **`granularity` and `labels`**: when `from != to`, `granularity` is `"day"` and `labels` is every Cairo date in `[from, to]`, ascending, `yyyy-MM-dd` (at most 366). **When `from == to`, `granularity` is `"hour"` and `labels` is the 24 Cairo hours `"00:00"` to `"23:00"`, `HH:mm`**, matching the existing function behaviour (hourly buckets for a single day); refunds and expenses are bucketed by the hour of their own timestamp. Every `salesPoints` / `netSalesPoints` array has exactly `labels.length` entries, zero-filled, aligned by index.
- `series[]`: restaurant lines first (ordered by `totalNetSales` descending, then name, then id), then the single `average` line when present. `key` is unique (`restaurant:<id>` / `average`). For `kind: "average"` the `restaurantId`, `nameAr`, `nameEn` are `null`.
- `salesPoints` / `netSalesPoints` are scoped to `branchIds` when one restaurant + branches are given. Amounts are in `currency` (no conversion).
- `totalSales` / `totalNetSales` (per series) = sum of that series' points. For the average line it is the average per restaurant over the period (`sum of averaged restaurants' totals / averageOf`).
- `averageOf`: number of restaurants averaged in the `average` line (the "others" group with `totalSales > 0`; zero-sales restaurants are excluded). `0` and **no `average` series** when there are none. The average line point = `sum over averaged restaurants of that bucket's value / averageOf` (constant divisor).
- `totals`: the sum over the **whole current selection** (not only the drawn lines): no selection = all restaurants of `currency`; 1 selected = that restaurant (scoped to `branchIds`); 2+ = all selected (so with more than 4 selected it includes the restaurants folded into the average line). So `totals.sales >= sum of the drawn lines' totalSales` (equal only when every restaurant of the selection has its own line). The UI shows it labelled "total of N restaurants" and never sums the drawn lines itself.
  - `totals.restaurantCount` (int, `>= 0`) = **N**, the number of restaurants in that selection, **including restaurants with zero sales** (no selection: every restaurant of `currency`; 1 selected: 1, whatever branches are picked; 2+: the number selected). It is independent of `averageOf`, which excludes zero-sales restaurants. Additive field (clients that ignore it keep working).
- A `currency` with no restaurants: `series: []`, `averageOf: 0`, totals 0 (200).

Line selection rules (exact; spec User Story 3 / FR-029). "Top 4" is ranked by `totalNetSales` over the period, descending; **ties are broken by name** (normalised `nameEn`, fallback `nameAr`, ascending) **then by id** ascending.

| `restaurantIds` | `branchIds`                     | Lines returned                                                                                                                                                                                                                                                     |
| --------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| none (`[]`)     | must be `[]`                    | Top 4 restaurants of that currency that have `totalSales > 0` + one `average` line over **all other** restaurants with `totalSales > 0`. Zero-sales restaurants never appear and are excluded from the average. If nobody has sales: `series: []`, `averageOf: 0`. |
| exactly 1       | optional (empty = all branches) | That restaurant's single line, scoped to `branchIds` if given. No average. Returned even when its sales are zero.                                                                                                                                                  |
| 2 to 4          | must be `[]`                    | One line per selected restaurant (even zero-sales ones), no average.                                                                                                                                                                                               |
| more than 4     | must be `[]`                    | Top 4 **of the selection** (same ranking) + one `average` line over the remaining selected restaurants that have `totalSales > 0`.                                                                                                                                 |

- Errors: 400 `SuperAdmin.Dashboard.BranchesRequireSingleRestaurant`, `SuperAdmin.Dashboard.BranchNotInRestaurant`, `SuperAdmin.Dashboard.TooManyIds` (`restaurantIds` > 200 or `branchIds` > 50), `SuperAdmin.Dashboard.CurrencyMismatch`, `SuperAdmin.Validation.Failed`, `SuperAdmin.Range.*`; 404 `Restaurant.NotFound`; 401; 403.

---

### 10. GET `SuperAdmin/Users/Summary` (R)

Counts for page 3. Customers are exposed **only** here, as one aggregate number. Does not touch Kill Bill (paid/free is endpoint 11).

| Part         | Type         | Rule                                  |
| ------------ | ------------ | ------------------------------------- |
| query `from` | `yyyy-MM-dd` | Required. Used only for `newSignUps`. |
| query `to`   | `yyyy-MM-dd` | Required.                             |

**200 response**:

```json
{
  "from": "2026-10-30",
  "to": "2026-11-28",
  "counts": {
    "customerAccounts": 18240,
    "restaurantOwners": 57,
    "restaurantStaff": 312,
    "platformUsers": 9
  },
  "newSignUps": 41
}
```

- `counts`: **current** totals (point in time "now"), blocked users included, deleted users excluded.
  - `customerAccounts`: `RestaurantUser` rows, i.e. **one account per restaurant, not distinct people** (the same person at two restaurants counts twice). The UI labels it accordingly. No endpoint lists customers.
  - `restaurantOwners`: users of the `RestaurantOwner` type / role.
  - `restaurantStaff`: users of the `RestaurantEmployee` type.
  - `platformUsers`: `Admin` type, or a null type with a platform assignment (`MqttAuthService.IsPlatformUserAsync` logic).
- `newSignUps`: users of all four groups whose `user.created_date` (nullable; rows with no date are not counted) falls in the period (Cairo dates).
- No last-login, no usage time.
- Errors: 400 `SuperAdmin.Range.*`; 401; 403.

---

### 11. GET `SuperAdmin/Users/PlanSummary` (R)

Paid and free restaurant users. A **separate endpoint** so the page loads this card independently of the fast figures: it may be slow and may fail without affecting endpoints 10 and 12.

No parameters.

**200 response**:

```json
{
  "paidRestaurantUsers": 240,
  "freeRestaurantUsers": 129,
  "asOf": "2026-11-28T10:15:00+02:00"
}
```

- Restaurant owners and restaurant staff are counted by their **restaurant's current subscription state** (paid or free), never by a per-user attribute. Platform users and customer accounts are excluded. A restaurant without a subscription counts as free. Approximate invariant: `paidRestaurantUsers + freeRestaurantUsers = counts.restaurantOwners + counts.restaurantStaff` of endpoint 10 at the same moment (may differ by concurrent changes).
- **Source and performance**: there is **no local mirror**. The backend reads each restaurant's state from Kill Bill through the existing subscription lookup (`SubscriptionValidationService`) and its 5-minute cache (`SubscriptionCache`). The first call (cold cache) iterates over **all restaurants** and may be slow (many Kill Bill calls); warm calls within 5 minutes are fast. Responses must still be **correct**: partial or estimated numbers are not allowed; on failure the endpoint fails (500) rather than returning partial counts. `asOf` is the instant the numbers were computed (the oldest cache entry used may be up to 5 minutes older).
- The client sets a long timeout for this call, shows a skeleton for its card only, and offers Retry on failure.
- **Proposed later optimisation, pending team decision**: a local mirror of subscription state (updated by Kill Bill events) so this and the plan filter of endpoint 13 are plain SQL.
- Errors: 401; 403; 500 (Kill Bill unreachable).

---

### 12. GET `SuperAdmin/Users/SignUps` (R)

New sign-ups over time for the chart of page 3.

| Part         | Type         | Rule      |
| ------------ | ------------ | --------- |
| query `from` | `yyyy-MM-dd` | Required. |
| query `to`   | `yyyy-MM-dd` | Required. |

**200 response**:

```json
{
  "granularity": "day",
  "points": [{ "date": "2026-11-27", "count": 3 }]
}
```

- `granularity` and bucket rules are exactly those of `Revenue/Series` (`<= 31` days day, `<= 120` days week, else month; zero-filled; ascending).
- `count`: sign-ups of all four groups (customer accounts included as an aggregate only) by `created_date` in Cairo. The sum of all `count` equals `Users/Summary.newSignUps` for the same period.
- Errors as endpoint 10.

---

### 13. GET `SuperAdmin/Users/Search` (R)

Paged, filterable users table. Lists restaurant owners, restaurant staff and platform users. **Never customers**.

| Part                 | Type         | Rule                                                                                                                                                                                                                                                                 |
| -------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| query `q`            | string       | Optional, max 100. Trimmed; contains-match on `full_name` or `email`, case-insensitive, Arabic-normalised (Conventions, Text matching). Whitespace-only = no filter.                                                                                                 |
| query `userType`     | enum         | Optional: `RestaurantOwner`, `RestaurantStaff`, `PlatformUser`. Any other value, including `Customer`, is 400 `SuperAdmin.Users.InvalidUserType`. Omitted = all three.                                                                                               |
| query `roles`        | string[]     | Optional, repeated (`roles=RestaurantManager&roles=RestaurantHR`). Role codes (`roles.name`). A user matches when they hold **any** of them. An unknown code matches nobody.                                                                                         |
| query `restaurantId` | GUID         | Optional. Restaurant users of that restaurant (implies not platform users). Unknown id is 404 `Restaurant.NotFound`.                                                                                                                                                 |
| query `plan`         | enum         | Optional: `paid` or `free`, by the user's restaurant's subscription (Kill Bill). Platform users are excluded when present. Other value 400 `SuperAdmin.Validation.Failed`. **Slow path** (see below): the portal uses a **long timeout** whenever `plan` is present. |
| query `signedUpFrom` | `yyyy-MM-dd` | Optional Cairo date, inclusive.                                                                                                                                                                                                                                      |
| query `signedUpTo`   | `yyyy-MM-dd` | Optional Cairo date, inclusive. `from <= to`, `to <= today(Cairo)`; **no 366-day cap**. Users with a null `created_date` never match a date filter.                                                                                                                  |
| query `isBlocked`    | bool         | Optional. `true` = blocked users, `false` = not blocked (`is_blocked` is nullable; `null` counts as not blocked).                                                                                                                                                    |
| query `pageNumber`   | int          | Optional, default 1.                                                                                                                                                                                                                                                 |
| query `pageSize`     | int          | Optional, default 10 (portal sends 10, 20 or 50).                                                                                                                                                                                                                    |
| query `sortBy`       | enum         | Optional: `name` or `signUpDate`, default `signUpDate`. **The portal has no sort control in v1 and sends neither `sortBy` nor `sortDir`** (the default order applies); they exist for the API only.                                                                  |
| query `sortDir`      | enum         | Optional: `asc` or `desc`, default `desc`.                                                                                                                                                                                                                           |

All filters combine with AND.

**200 response**:

```json
{
  "items": [
    {
      "id": "9c8b7a6d-5e4f-4321-a0b9-c8d7e6f5a4b3",
      "name": "Mona Hassan",
      "email": "mona@alsham.com",
      "roles": ["RestaurantManager", "RestaurantHR"],
      "restaurantId": "7d1c2f0e-3a5b-4c8e-9a41-0b2f6e8d9c11",
      "restaurantNameAr": "مطعم الشام",
      "restaurantNameEn": "Al Sham Restaurant",
      "signUpDate": "2026-11-20T10:02:44+02:00",
      "isBlocked": false
    },
    {
      "id": "1f2e3d4c-5b6a-4978-8695-a4b3c2d1e0f9",
      "name": "Omar Ali",
      "email": "omar@ja3an.com",
      "roles": ["SystemSupport"],
      "restaurantId": null,
      "restaurantNameAr": null,
      "restaurantNameEn": null,
      "signUpDate": null,
      "isBlocked": false
    }
  ],
  "pageNumber": 1,
  "pageSize": 10,
  "totalCount": 378
}
```

- `name` (`full_name`) and `email` are nullable. `roles` is multi-valued (a user can hold several); role codes come from `roles.name`: platform `SystemOwner`, `SystemAdmin`, `SystemSupport`; restaurant `RestaurantOwner`, `RestaurantManager`, `RestaurantHR`, `RestaurantCashier`, `RestaurantWaiter`, `BranchManager`, `BranchFloorSupervisor` (removed legacy codes such as `RestaurantOperation` may still appear on old users; the client shows unknown codes raw). The client ships this fixed list for the filter.
- `restaurantId` and `restaurantNameAr/En` come from `user.restaurant_id` or the assignment; `null` for platform users (client shows "not applicable").
- `signUpDate`: nullable instant (`created_date`). `isBlocked`: non-null bool (`is_blocked == true`); the UI shows Active / Blocked from it.
- Sort: by the chosen field/direction (`name` = normalised name), nulls last, then `id` ascending.
- **Plan filter slow path**: the backend resolves the paid (or free) restaurant set from Kill Bill through the existing subscription lookup and 5-minute cache, then filters. The first call over all restaurants may be slow; the response must still be correct. The client uses a **long timeout** for any call with `plan`, does not retry it automatically, shows the table loading state and allows cancelling by changing the filter. Local mirror = proposed later optimisation (see endpoint 11).
- **Never returned**: phone, mobile, `national_id`, `pin_code`, addresses, last login, usage time, IP, any customer, any credential.
- `totalCount`: after all filters.
- Errors: 400 `SuperAdmin.Users.InvalidUserType`, `SuperAdmin.Paging.Invalid`, `SuperAdmin.Range.Invalid`, `SuperAdmin.Range.FutureDate`, `SuperAdmin.Validation.Failed`; 404 `Restaurant.NotFound`; 401; 403.

---

## Error codes

Codes follow the backend naming style (`Area.Reason`, PascalCase, dotted); all `SuperAdmin.*` codes and `Restaurant.NotFound` are **new** and mapped to the status below by the new controller. Field errors in `validationErrors` use the property name as `code`.

| HTTP | Body                                      | error.code                                             | When                                                                                                      | What the browser does                                                                   |
| ---- | ----------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| 401  | empty                                     | (none)                                                 | Missing, invalid or expired token                                                                         | Tries silent renewal once; if impossible shows "session expired" and returns to sign-in |
| 403  | `{error, permission, message, timestamp}` | (none; `error` = `"Forbidden"`)                        | Valid token without `PlatformAdministration`                                                              | Signs the user out, shows "this portal is for platform staff only"                      |
| 400  | Result                                    | `SuperAdmin.Validation.Failed`                         | Generic malformed query/body (blank `q`, bad enum, bad GUID, bad currency); details in `validationErrors` | Shows field/message error with Retry where applicable                                   |
| 400  | Result                                    | `SuperAdmin.Range.Invalid`                             | `from > to`, unparsable date                                                                              | Keeps the previous valid period; shows the range message                                |
| 400  | Result                                    | `SuperAdmin.Range.TooLong`                             | Range longer than 366 days                                                                                | Keeps the previous valid period; shows the max-366-days message                         |
| 400  | Result                                    | `SuperAdmin.Range.FutureDate`                          | `to` (or `signedUpTo`) after today in Cairo                                                               | Keeps the previous valid period; shows the message                                      |
| 400  | Result                                    | `SuperAdmin.Paging.Invalid`                            | `pageNumber < 1`                                                                                          | Treated as a client bug: generic error with Retry                                       |
| 400  | Result                                    | `SuperAdmin.Dashboard.BranchesRequireSingleRestaurant` | `branchIds` sent with 0 or 2+ `restaurantIds`                                                             | Clears branch selection; client bug if it happens                                       |
| 400  | Result                                    | `SuperAdmin.Dashboard.BranchNotInRestaurant`           | A branch id does not belong to the single selected restaurant                                             | Clears branch selection and reloads the branch list                                     |
| 400  | Result                                    | `SuperAdmin.Dashboard.TooManyIds`                      | `restaurantIds` > 200 or `branchIds` > 50                                                                 | Generic error with Retry                                                                |
| 400  | Result                                    | `SuperAdmin.Dashboard.CurrencyMismatch`                | A selected restaurant's currency differs from the request `currency`                                      | Drops that restaurant from the selection and reloads                                    |
| 400  | Result                                    | `SuperAdmin.Users.InvalidUserType`                     | `userType` not one of the three allowed (a customer type is always rejected)                              | Generic error; filter reset                                                             |
| 404  | Result                                    | `Restaurant.NotFound`                                  | Restaurant id (route, `restaurantIds`, `restaurantId` filter) does not exist                              | Shows "restaurant not found" empty state; for a selection, drops the id and reloads     |
| 304  | empty                                     | (none)                                                 | `Restaurants/Options` or `SuperAdmin/Lookups` with matching `If-None-Match`                               | Uses the cached copy (not an error, no message)                                         |
| 500  | ProblemDetails                            | (none; do not read `detail`)                           | Unexpected failure, Kill Bill unreachable                                                                 | The section/card shows its own error with a Retry action; other sections stay intact    |

The browser maps `ERRORS.<code>` i18n keys and falls back to `error.message`. No 409, 413, 415 or 422 is produced by this file.

## Assumptions (status after backend verification)

| #   | Assumption                                                        | Verification result                                                                                                                          | Impact                                                               |
| --- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| 1   | Payments store amount incl. VAT, restaurant and outcome           | Partly right: product is **not** stored, subscription refunds are **not** stored; payment type is                                            | Split by payment type; refunds/net income and product split deferred |
| 2   | VAT is a flat 14%, excl-VAT is `Round(gross/1.14)` per payment    | **Confirmed** (`amount`, `subtotal`, `tax_amount`, `tax_rate` stored per row)                                                                | None                                                                 |
| 3   | Restaurants share one currency                                    | **Wrong**: per-restaurant `Currency`, no FX                                                                                                  | Currency filter on endpoint 9, `currency` on options                 |
| 4   | Orders have cancelled/test flags; refunds and expenses have dates | **Confirmed** with corrections: correct cancelled GUID `...00000000001f`; expense date = `created_date`; no per-day refund/expense query yet | New platform-wide function                                           |
| 5   | At most 200 restaurants                                           | **Unverified** (`Options` now returns active and inactive restaurants, so the count is the total ever created)                               | `Options` and `restaurantIds` cap may need paging                    |
| 6   | Role codes are a fixed list                                       | **Confirmed**, multi-valued, `RestaurantManager` not `Manager`                                                                               | `roles[]` filter                                                     |
| 7   | `created_date` and `is_blocked` exist for all users               | **Partly wrong**: both nullable                                                                                                              | `signUpDate` nullable, `isBlocked` derived                           |
| 8   | Day ids 0 = Sunday                                                | **Wrong**: GUIDs, SAT..FRI                                                                                                                   | API exposes `SAT..FRI` codes                                         |
| 9   | Zones are polygons; fee and distance on the branch                | **Confirmed** with corrections (one main zone per branch; fields non-nullable; distance unit unclear)                                        | Open question: metres assumed                                        |
| 10  | Logo URLs are public CDN URLs                                     | **Wrong**: presigned 1-hour or API redirect                                                                                                  | `logoUrl` is opaque and never modified                               |
| 11  | Paid/free and plan names are stored                               | **Wrong**: Kill Bill only                                                                                                                    | `Users/PlanSummary`, slow-path filter                                |

## Versioning

- This is **Draft v2**. Additive changes (new response fields, new enum values documented as extensible) are non-breaking: clients ignore unknown fields. Removing/renaming a field, changing a type or an error code, or tightening a rule is breaking and requires `v2` (new controller names or an `api-version` segment agreed with the backend) and an update of this contract and of the mock services in the same change.
- Enums documented as closed (`userType`, `granularity`, `kind`, `status`, `appType`, `deviceType`, `paymentTiming`, day codes) are closed for this version; `priceRange` and `businessType` are closed to the codes listed. `totals.restaurantCount` is an additive field of Draft v2.

## Changes from the first draft after backend verification

Removed:

- **Endpoint** `GET SuperAdmin/Restaurants/Search` (search-as-you-type): the browser searches `Restaurants/Options` locally, so there is no per-keystroke request. Endpoint count stays 13 (Search removed, Lookups added; Options is now #3 and Lookups #4, #5..#13 keep their numbers).
- **Fields**: `refunds`, `netIncome` (Summary); `byProduct`, `productTotals` (Series); `images[]`, `socialLinks[]`, `dineInEnabled`, `isAcceptingOrders`, `allowScheduledOrders`, `preparationTimeMinutes`, `taxIncluded`, `currentPlan.id`, `currentPlan.limits.*` (incl. `maxImages`, `maxDeliveryZonesPerBranch`), `activeGrantId`, `workingHours[{from,to,days}]`, device `type`; `closedByName`, `cashDifference` (own formula), `totalSales` per shift, `closedAt`-based `category` code; `status` filter of Users/Search; `role` (single); `counts.customers` and `paidRestaurantUsers/freeRestaurantUsers` from Summary.
- **Concepts**: `AccessSuperAdminPortal`; `Idempotency-Key`, flag I and `Idempotency.*`; `ResponseModel<T>`; `Auth.NotPlatformUser`, `Auth.Unauthenticated`, `Auth.Forbidden`, `Server.Error` codes (replaced by real status behaviour); 413/415/422; `Validation.InvalidPaging` page-size range; 366-day cap and platform-currency conversion in endpoint 9; the "completed orders" sales definition.

Added:

- Endpoint 11 `GET Users/PlanSummary`.
- `Revenue/Summary`: `failedPaymentAttempts`. `Revenue/Series`: `byPaymentType`, `paymentTypeTotals`.
- `RestaurantOption.currency`. `Restaurants/List`: `isPaid`, plan = product name.
- **Remediation round**: `GET SuperAdmin/Lookups` (cuisines, price ranges, business types, ETag); `Restaurants/Options` now returns **all** restaurants (active and inactive) with `isActive`; `logoUrl` is declared opaque; Open-shift, truncation and period rules of Financials spelled out; long timeout for the plan-filtered `Users/Search`; the Details example `callCenterNumber` now satisfies the edit rule (legacy values are noted); Arabic text matching moved to Conventions and mirrored by a client helper.
- `RestaurantsSales` request `currency` (default EGP), response `granularity` (`day`/`hour`; single day returns 24 hourly points labelled `HH:mm`), code `CurrencyMismatch`.
- `Details`: `callCenterNumber`, `orderingSettings {offersDelivery, offersPickup, paymentTiming, payFirstHoldMinutes}`, `settings {currency, enableTax, taxRatePercent (14, read-only), enableOnlinePayment, enableCashOnDelivery, restaurantUnderConstruction}`, six named social fields, codes for cuisine / businessType / priceRange (`$`..`$$$$`), branch flags (`isOnlineOrderingDisabled`, `isPickupDisabled`, `isDeliveryDisabled`, `isBusy`), flat `latitude`/`longitude`, 7-row `workSchedule`, non-nullable delivery fields (metres), `currentPlan {productNameAr/En, isPaid}`, device fields (`appType`, `deviceType`, `model`, `os`, `osVersion`, `appVersion`, `activatedAt`, `deactivatedAt`, derived `isActive`).
- `Financials`: `status`, `expectedCash`, `difference`, `differenceNote`, `reviewedByName`, `reviewedAt`; expenses `categoryName`, `notes`.
- `Users/Summary`: `customerAccounts`. `Users/Search`: `roles[]`, `isBlocked`, nullable `signUpDate`, plan filter slow path.
- Sections: real status table, per-field date table, Mock obligations, Deferred, Backend work implied.

Renamed:

- `customers` to `customerAccounts`; `isActive` to `isBlocked` (inverted); `status` filter to `isBlocked`; `role` to `roles`; `failedPayments` to `failedPaymentAttempts`; `Restaurants.NotFound` to `Restaurant.NotFound`; `Validation.*` / `Dashboard.*` / `Users.*` to the `SuperAdmin.*` prefix; `deliveryEnabled`/`pickupEnabled` to `offersDelivery`/`offersPickup`; `note`/`category` (expenses) to `notes`/`categoryName`; `location{latitude,longitude}` to flat `latitude`/`longitude`.
- Paging shape unified on `{items, pageNumber, pageSize, totalCount}`, default page size 10 (was 20).

## Backend work implied by this contract

New endpoints and functions:

1. A new `SuperAdmin` controller family with the 13 endpoints above, authorised by `PlatformAdministration`; paging with the notifications shape (not `PagedResultResponce`); explicit string enum converters; the status mapping (400/403/404, no 409/413/415/422 here) and the new `SuperAdmin.*` / `Restaurant.NotFound` codes; ETag/304 for `Options` and `Lookups`; `Cache-Control: no-store`; suppress exception `detail` in 500s of this controller.
2. Revenue queries over `subscription_payments` (Summary, Series with Cairo bucketing and week/month clamping; `totalExclVat = SUM(subtotal)`, `vatAmount = SUM(tax_amount)`, `totalInclVat = SUM(amount)` using the stored per-payment values, never a rounding of the total) and a count over `subscription_payment_sessions` (status Failed) with a documented date column.
3. A new platform-wide Postgres function for `RestaurantsSales` (grouped by restaurant and Cairo day/hour, currency filter, orders with the correct non-cancelled rule, refunds by `processed_date`/`created_date`, expenses by `created_date`, top-4 + average with deterministic tie-break), with the `.vN` revision plus migration (`FunctionRevisionTests`) and a supporting index or daily rollup. `totals {sales, netSales, restaurantCount}` are computed over the **whole selection** (all restaurants of the currency when none is selected), with `restaurantCount` counting zero-sales restaurants. **Contract risk (FR-029)**: the line-selection rule (top 4 by net sales, tie-break by name then id, average over non-zero restaurants with a constant divisor) lives **only on the server**; the page renders `series` as received and has no cross-check, so the function needs its own tests with the cases of the table above (0, 1, 2 to 4, 5+ selected; zero-sales restaurants; ties).
4. Arabic normalisation helper (tashkeel, tatweel, alef, ya, ta marbuta) applied to stored names and queries of `Restaurants/List` and `Users/Search`. The browser's client helper for the Options search implements the same algorithm; the two must agree (shared test vectors).
   4a. **`Restaurants/Options` semantics**: return **all** restaurants (active and inactive) with `isActive`, `currency` and `branchCount`, ordered as documented, with a strong ETag and 304 on a matching `If-None-Match`; the 200-row ceiling is unverified.
   4b. **`SuperAdmin/Lookups`** (new endpoint, #4): cuisines from the `cuisines` table, price ranges and business types from `lookup_details` (lists `PriceRange`, `BusinessType`), items `{code, nameAr, nameEn}`, active rows only, ETag/304.
   4c. **Changed-fields-only validation** for the Basics edit (the new length / format validators apply only to fields whose value differs from the stored one, so legacy values stay savable): specified in the grants contract, endpoint 8, and listed in its Backend work.
5. Restaurant details read (whitelist DTO) joining ordering settings, `user_settings`, branches, work schedule (GUID day mapping to `SAT..FRI`, 7 rows), delivery fields, zones (view-only), devices (derived `isActive`, never MAC/IP/networkInfo/token hash), menu counts, social links, cuisine / business type / price range codes; confirm whether a zone `name` exists.
6. Financials read: shifts with `ShiftCashService` for cash / non-cash sales, expenses with `created_date` in Cairo, caps and `isTruncated`.
7. Users: Summary counts, SignUps, Search with `roles[]`, `isBlocked`, nullable fields, never exposing phone / mobile / `national_id` / `pin_code`.
8. **Kill Bill lookups**: plan (product) name and paid/free per restaurant for `Restaurants/List`, `Details.currentPlan`, `Users/PlanSummary` and the `Users/Search` plan filter, via the existing subscription lookup and 5-minute cache; define the all-restaurants iteration (batching, concurrency limit, timeouts) and keep results correct when cold.

Existing bugs to fix (dashboards expose them):

9. **Fix the four box functions using the wrong cancelled GUID** (`3ce22c9a-...-000000000002`, an order-item status, instead of `8f5a0f3e-9c51-4bf2-9827-00000000001f`): `get_total_sales_box`, `get_total_count_canceled_orders_box`, `get_total_online_card_orders_box`, `get_total_cash_collection_orders_box` (cancelled orders currently count as sales). Each changed function needs a `.vN` revision and a migration.

Tests and housekeeping:

10. Add every new endpoint to `EndpointAuthorizationCoverageTests`; tests for the status mapping, the paging shape, enum string output, the 7-row work schedule, the single-day hourly buckets and the whitelist (no forbidden field serialised).
11. Confirm with the team: which unbacked items stay out (refunds/net income, product split, local subscription mirror, zone editing) and the open questions below.

## Open questions

1. `maximumDeliveryDistance` unit: metres assumed (default 20000), shown in km. To confirm.
2. Number of restaurants at most 200 (`Options`, `restaurantIds`): unverified by the backend.
3. Failed-attempt period: which `subscription_payment_sessions` timestamp defines "in the period"; and whether subscription payments are always EGP.
4. `RestaurantsSales` with a selected restaurant of another currency: contract says 400 `CurrencyMismatch`; the alternative is to silently omit it. To confirm.
5. Zone `name`: not verified as a stored column.
6. `logoUrl`: public redirect (preferred) or presigned 1-hour URL; the backend picks one and documents it.
7. Menu counts filters (active / deleted) not verified.
8. Deferred pending team decision: subscription refunds and net income, product split, local subscription mirror, delivery-zone editing.
9. Live JSON form of instants (`Z` vs `+00:00`) not verified at runtime; the client must parse offsets either way.
