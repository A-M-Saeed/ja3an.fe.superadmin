# Data Model: Ja3an Super Admin Portal

**Feature**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md) | **Contracts**: [dashboards](contracts/superadmin-dashboards-api.md), [grants](contracts/superadmin-grants-api.md) | **Backend reality**: [backend-verification.md](backend-verification.md)

This portal owns no database. The entities below are the shapes the UI works with, decoded from the contracts, and the rules it applies. The server remains the source of truth; the client only ticks displayed time text and asks the server again when a boundary is crossed. Field names, types and formats are the contracts' exact ones (camelCase, string enums, offset-bearing instants). Every UI field below exists in a contract; the few that depend on backend work are listed in "Field-to-contract traceability".

**Citing field rules**: tasks cite a constrained field as `data-model.md Entity.field` (for example `Basics.callCenterNumber`). The length, format and range rules for those fields live in the **Validation rules** section, which has one stable heading per group (`Validation rules > Basics`, `> Branch location`, `> Working hours`, ...); the entity rows below point to those headings, and tasks may cite `data-model.md Validation rules > <section>` directly.

## Formats used everywhere

| Kind                                | Format                                                                                                                                                                                                                                                                           | Example                     |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| Instant                             | ISO-8601 with explicit offset, parsed offset-aware; never assume `Z` (`+00:00` and `+02:00` both occur)                                                                                                                                                                          | `2026-11-28T10:15:00+02:00` |
| Cairo business date, day bucket     | `yyyy-MM-dd`, Africa/Cairo                                                                                                                                                                                                                                                       | `2026-11-28`                |
| Hour label (single-day sales chart) | `HH:mm`, Cairo                                                                                                                                                                                                                                                                   | `14:00`                     |
| Working-hour time                   | `HH:mm`, 24-hour, branch-local                                                                                                                                                                                                                                                   | `22:30`                     |
| Money                               | JSON number, 2 decimals, shown with its currency through the `money` pipe; Latin digits in both languages. Page 4 amounts (branch delivery fee, shifts, expenses, totals, fee input) use the restaurant's `Settings.currency` (`Financials.currency` for the financials section) | `1140.00`                   |
| Enums                               | strings (`Pos`, `PayLater`, `SAT`, `InProgress`, ...)                                                                                                                                                                                                                            |                             |
| Paging                              | `{ items, pageNumber, pageSize, totalCount }` for every paged endpoint; the portal always sends `pageSize` 10, 20 or 50 (default **20** for the restaurant cards, restaurant rows and the tables)                                                                                |                             |

## Identifiers

| Id                                                                    | Made by | Format             | Notes                                                                                                                                      |
| --------------------------------------------------------------------- | ------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `restaurantId`, `branchId`, `deviceId`, `zoneId`, `userId`, `grantId` | backend | GUID               | Never created by the client. `grantId` is the only restaurant reference on an edit call; the client never sends `restaurantId` on an edit. |
| `grant.number`                                                        | backend | sequential integer | Shown in tables, the edit banner, the changes list and the audit log.                                                                      |
| `version`                                                             | backend | integer            | Compare-and-set token sent on Start, TakeOver and Complete. Edits do not change it.                                                        |

There is no client-generated key of any kind (no idempotency key).

## Entities

### Session (UI, `sa_user`)

| Field                         | Type     | Rule                                                                                                                                                        |
| ----------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `userId`                      | GUID     | from the shared login response                                                                                                                              |
| `roles`                       | string[] | role codes from the login response; must intersect `PLATFORM_ROLES` (`SystemOwner`, `SystemAdmin`, `SystemSupport`; legacy `Admin` counts as `SystemOwner`) |
| `permissions`                 | string[] | informational; only hides UI (the server enforces `PlatformAdministration`)                                                                                 |
| `displayName`                 | string   | login response `name`, fallback `email`                                                                                                                     |
| `accessToken`, `refreshToken` | string   | stored under `sa_token`, `sa_refresh`                                                                                                                       |

Any account can sign in through the shared `api/User/Login`. If `roles` does not intersect `PLATFORM_ROLES` the portal immediately revokes the issued refresh token, writes no `sa_*` key, creates no session and shows the "platform staff only" message. A Session object therefore exists only for platform staff. A 403 permission-denial body on any later call signs the user out with the same message.

### ApiError (UI)

The real `Result<T>` failure, decoded: `{ status: number, code: string, message?: string, validationErrors: {code, message}[], holder?: {id, name} }`.

- `code` = `error.code` of the Result body; for field errors the property name is the `code` inside `validationErrors`.
- `message` = `error.message`, a fallback only; the UI maps `ERRORS.<code>` i18n keys first.
- `holder` is read from `value.holder` and is set only for `Grant.AlreadyStarted`, `Grant.HolderChanged` and `Grant.NotHolder` (the only failures with a non-null `value`). If it is missing the UI refetches `Grants/{id}`.
- `code` is `Network` for status 0 or timeout, and `Unknown` when the server sent none. 401 has an empty body (never parsed); 403 permission denial has the body `{error, permission, message, timestamp}` (not a Result); 500 is ProblemDetails and its `detail` is never read or shown.
- Statuses used: 400, 401, 403, 404, 409 (Result body), 500, plus 304 on `Restaurants/Options` and `SuperAdmin/Lookups`. **304 is not an error**: it means "use the cached copy" and is never turned into an `ApiError`. Never 413, 415, 422. There is no `retryAfter`.
- `holder` is also the source of message parameters: `translateApiError(error)` passes `{ name: holder.name }` to the `ERRORS.<code>` text of `Grant.AlreadyStarted`, `Grant.HolderChanged` and `Grant.NotHolder`. A body with `error.code` (a Result) never signs the user out, even on 403 (`Grant.NotHolder`); only the `{ error, permission, message, timestamp }` body does.

### Period (UI, `shared/models/period.ts`)

| Field         | Type                                    | Rule                                                                                                                                                                                                                                        |
| ------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `preset`      | `today`, `7d`, `30d`, `month`, `custom` | default `30d`. All presets are computed on the **Africa/Cairo** date: `today` = `[today, today]`; **Last N days** (`7d`, `30d`) = `[today - (N - 1), today]` (N days including today); **This month** = `[1st of the current month, today]` |
| `range`       | `{from, to}` (`yyyy-MM-dd`, Cairo days) | `from <= to`, `to <= today(Cairo)`, length <= 366 days, both ends inclusive                                                                                                                                                                 |
| custom errors | `invalid`, `order`, `future`, `tooLong` | map to `SuperAdmin.Range.Invalid`, `.Invalid`, `.FutureDate`, `.TooLong`; an invalid custom range never replaces the applied period                                                                                                         |

### NotificationItem (existing `api/Notifications/*`)

`id`, `title`, `body`, `categoryCode`, `categoryName`, `icon`, `color`, `priority`, `imageUrl`, `actionLink`, `isRead`, `readAt`, `createdAt`.

- `title`, `body`, `categoryName` are already localised by the server (stored as ar and en pairs, picked per `Accept-Language`: any `en*` is English, else Arabic, fallback to the other if empty). The UI never translates them; a language change refetches.
- `priority`: `Critical`, `ActionNeeded` or `Digest`. `color`: hex string (for example `#2563EB`). `icon`: icon name string. `imageUrl`: nullable.
- `createdAt`, `readAt` (nullable): instants with the Cairo offset.
- Portal categories (new, seeded by the backend): `support_request_new` (ActionNeeded), `support_grant_expiring` (Critical), `support_request_taken_over` (ActionNeeded).
- `actionLink`: `superadmin:support-requests/{grantId}` (the backend extends `NotificationTargets` to accept it). The UI parses it, marks the notification read and opens page 5 on that grant; a 404 on the grant shows "request not found".
- Platform users have no restaurant; no `X-Branch-Id` header is sent. Real time is a ping only: on a ping the UI refetches `GetMyUnreadCount` and `GetMyLatest`.

### Revenue (P2)

| Entity           | Fields                                                                                                                            | Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RevenueSummary` | `from`, `to`, `currency`, `totalInclVat`, `totalExclVat`, `vatAmount`, `payingRestaurants`, `failedPaymentAttempts`               | `totalInclVat = SUM(amount)`, `totalExclVat = SUM(subtotal)`, `vatAmount = SUM(tax_amount)` over the stored per-payment values, so `totalInclVat = totalExclVat + vatAmount` always holds; each payment stores `subtotal = Round(amount / 1.14)` and `tax_amount = amount - subtotal` (per-payment rounding), so `totalExclVat` is **not** `Round(totalInclVat / 1.14)` (three payments of 10.00: 8.77 each, sum 26.31, not 26.32; VAT 3.69); the client never recomputes any of them and the mock sums per payment; only Paid payments count; `failedPaymentAttempts` counts failed payment sessions and never adds to revenue; zero-amount rows do not count as paying restaurants. No refunds, no net income. |
| `RevenuePoint`   | `date` (Cairo `yyyy-MM-dd`), `inclVat`, `exclVat`, `byPaymentType {newSubscription, renewal, planChange, addOn}`                  | zero-filled, ascending; `inclVat = SUM(amount)` and `exclVat = SUM(subtotal)` of the bucket (stored per-payment values); the four `byPaymentType` values sum to `exclVat`; all `exclVat` values sum to `RevenueSummary.totalExclVat`                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `RevenueSeries`  | `granularity` (`day`, `week`, `month`), `currency`, `points[]`, `paymentTypeTotals {newSubscription, renewal, planChange, addOn}` | granularity chosen by the server (<= 31 days day, <= 120 week, else month); the client never sends it; split is by payment type, never by product                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

### Restaurants sales (P3)

| Entity                | Fields                                                                                                                                             | Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RestaurantOption`    | `id`, `nameAr?`, `nameEn?`, `isActive`, `currency`, `branchCount`                                                                                  | `Options` returns **every restaurant, active and inactive** (at most 200 assumed, unverified); inactive ones are labelled "inactive" in the search and the filters; `currency` is normalised to upper case and valid only as `^[A-Z]{3}$` (otherwise shown as the raw code); page 2 filters it client-side by the selected `currency` (search and filter list alike), while the users filter on page 3 lists every restaurant; a 304 means use the cached list                                                                                                                                                                                                                                                  |
| `BranchOption`        | `id`, `nameAr`, `nameEn`                                                                                                                           | only for one selected restaurant with `branchCount > 0`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `SalesSelection` (UI) | `currency` (default `EGP`), `restaurantIds: Set`, `branchIds: Set`, `searchText`                                                                   | one restaurant set shared by search and filter; **search is client-side over `RestaurantOption` (the `Options` list)**, using the same Arabic normalisation as the server (client helper: remove tashkeel and tatweel, fold alef variants, `ى` to `ي`, `ة` to `ه`, collapse whitespace, case-fold Latin), contains-match on both names; there is no search endpoint; branch picks exist only while exactly one restaurant is selected; restaurants of another currency are not offered (neither in the search nor in the filter list) and are dropped when the currency changes                                                                                                                                 |
| `SalesRequest`        | `from`, `to`, `currency`, `restaurantIds[]`, `branchIds[]`                                                                                         | read-only POST; `restaurantIds` max 200, `branchIds` max 50                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `SalesLine`           | `key`, `kind` (`restaurant`, `average`), `restaurantId?`, `nameAr?`, `nameEn?`, `salesPoints[]`, `netSalesPoints[]`, `totalSales`, `totalNetSales` | `average` line has null id and names; arrays have exactly `labels.length` entries; the page **renders `series` exactly as received** (the server decides which lines are drawn), the `average` line dashed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `SalesResult`         | `currency`, `granularity` (`day`, `hour`), `labels[]`, `series[]`, `averageOf`, `totals {sales, netSales, restaurantCount}`                        | `day`: labels are Cairo `yyyy-MM-dd` (at most 366); `hour` (when `from == to`): 24 labels `00:00` to `23:00`; `totals` cover the **whole selection**, not only the drawn lines: no restaurant selected = every restaurant of the currency, 1 selected = that restaurant (scoped to `branchIds`), 2 or more = every selected restaurant (so with more than 4 selected the totals include the restaurants folded into the average line); `totals.restaurantCount` = the number of restaurants in that selection **including zero-sales restaurants** (the UI shows "total of N restaurants", singular for 1); `averageOf` still excludes zero-sales restaurants; the UI never sums the drawn lines for the totals |

Sales = every non-cancelled order, excluding test orders (same as the restaurant dashboard); cancelled and test orders exist in the mock seed so the exclusion is testable. Net sales = sales - refunds - expenses, each by its own Cairo day or hour; it may be negative. No currency conversion anywhere.

### Users (P4)

| Entity         | Fields                                                                                                                                                                                                                                                                                                                                                                                             | Rules                                                                                                                                                                                                                                                                                                                                        |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `UsersSummary` | `from`, `to`, `counts {customerAccounts, restaurantOwners, restaurantStaff, platformUsers}`, `newSignUps`                                                                                                                                                                                                                                                                                          | `customerAccounts` is one per restaurant (a person at two restaurants counts twice), labelled so; aggregate only; no paid/free here                                                                                                                                                                                                          |
| `PlanSummary`  | `paidRestaurantUsers`, `freeRestaurantUsers`, `asOf` (instant)                                                                                                                                                                                                                                                                                                                                     | own endpoint, own card, own load state, long timeout; restaurant owners and staff only; fails as a whole (500), never partial; approximate invariant `paid + free = restaurantOwners + restaurantStaff`                                                                                                                                      |
| `SignUpPoint`  | `date`, `count` (series: `granularity`, `points[]`)                                                                                                                                                                                                                                                                                                                                                | granularity as revenue; sum of counts equals `newSignUps`                                                                                                                                                                                                                                                                                    |
| `UserRow`      | `id`, `name?`, `email?`, `roles[]`, `restaurantId?`, `restaurantNameAr?`, `restaurantNameEn?`, `signUpDate?` (instant), `isBlocked`                                                                                                                                                                                                                                                                | never a customer; `roles` multi-valued, all shown (unknown or legacy codes shown raw); `name`, `email`, `signUpDate` nullable and shown as "not available"; Active/Blocked from `isBlocked`; platform users have null restaurant fields (shown "not applicable"); no phone, no last login, no usage time                                     |
| `UsersQuery`   | `q`, `userType` (`RestaurantOwner`, `RestaurantStaff`, `PlatformUser`), `roles[]`, `restaurantId`, `plan` (`paid`, `free`), `signedUpFrom`, `signedUpTo`, `isBlocked`, `pageNumber`, `pageSize` (10, 20 or 50; default 20). `sortBy` / `sortDir` exist in the API only: **v1 has no sort control** and the portal never sends them (default order: `signUpDate` descending, nulls last, then `id`) | `userType` never `Customer`; `roles` matches users holding any of the codes; the `plan` filter is the slow path (long timeout, no automatic retry); `q` trimmed, max 100; sign-up dates are Cairo dates, `to <= today`, no 366-day cap; a user with a null `signUpDate` never matches a date filter (see `Validation rules > Users filters`) |

Role codes shipped for the filter: `SystemOwner`, `SystemAdmin`, `SystemSupport`, `RestaurantOwner`, `RestaurantManager`, `RestaurantHR`, `RestaurantCashier`, `RestaurantWaiter`, `BranchManager`, `BranchFloorSupervisor`.

### Restaurant directory and details (P5, whitelist DTO)

| Entity               | Fields                                                                                                                                                                                                                                                                                                                                                                             | Rules                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RestaurantListItem` | `id`, `nameAr?`, `nameEn?`, `logoUrl?`, `planNameAr?`, `planNameEn?`, `isPaid`, `isActive`, `branchCount`                                                                                                                                                                                                                                                                          | server paged; plan names are the product names (Ja3an / Ja3an Connect); no subscription = both names null and `isPaid` false                                                                                                                                                                                                                                                                                                          |
| `RestaurantDetails`  | `id`, `isActive`, `basics`, `settings`, `branches[]`, `currentPlan?`, `menuCounts`, `devices[]`                                                                                                                                                                                                                                                                                    | whitelist; shifts and expenses are a separate call                                                                                                                                                                                                                                                                                                                                                                                    |
| `Basics`             | `nameAr?`, `nameEn?`, `descriptionAr?`, `descriptionEn?`, `logoUrl?`, `callCenterNumber?`, `domain?`, `subdomain?`, `cuisine?` (code), `priceRange?` (`$`, `$$`, `$$$`, `$$$$`), `businessType?` (`Restaurant`, `CloudKitchen`, `Individual`, `Cafe`), `facebook?`, `instagram?`, `x?`, `youtube?`, `snapchat?`, `tiktok?`, `orderingSettings`                                     | one logo (`logoUrl` opaque, never modified), no gallery; `domain`, `subdomain`, `businessType` never editable; the six social links are named flat fields on read (the save body nests them under `socialLinks{...}`; no WhatsApp, no Website); cuisine, price range and business type are codes (labelled from `Lookups`, raw code as fallback), not ids; field rules in `Validation rules > Basics`, applied to changed fields only |
| `OrderingSettings`   | `offersDelivery`, `offersPickup`, `paymentTiming` (`PayLater`, `PayFirst`), `payFirstHoldMinutes` (5..240)                                                                                                                                                                                                                                                                         | `PayLater` sends orders to the kitchen before payment, `PayFirst` holds them until paid                                                                                                                                                                                                                                                                                                                                               |
| `Settings`           | `currency`, `enableTax`, `taxRatePercent` (always 14, read-only), `enableOnlinePayment`, `enableCashOnDelivery`, `restaurantUnderConstruction`                                                                                                                                                                                                                                     | only `enableTax` is editable of the tax pair; no "tax included"; shown and edited in the Settings section; rules in `Validation rules > Settings`                                                                                                                                                                                                                                                                                     |
| `Branch`             | `id`, `nameAr`, `name`, `address?`, `addressAr?`, `phoneNumber?`, `alternativePhoneNumber?`, `cityName`, `cityNameAr`, `governerateName`, `governerateNameAr`, `countryName`, `countryNameAr`, `isMain`, `isDisabled`, `isOnlineOrderingDisabled`, `isPickupDisabled`, `isDeliveryDisabled`, `isBusy`, `latitude?`, `longitude?`, `workSchedule[7]`, `delivery`, `deliveryZones[]` | branches cannot be added or deleted; city, governorate, country, `isMain`, `isDisabled` are read-only in the portal; `governerate` is the contract's spelling                                                                                                                                                                                                                                                                         |
| `WorkDay`            | `day` (`SAT`, `SUN`, `MON`, `TUE`, `WED`, `THU`, `FRI`), `from?`, `to?`, `is24Hours`                                                                                                                                                                                                                                                                                               | always 7 rows in this order; closed = `from` and `to` null and `is24Hours` false; 24 hours = `is24Hours` true with null times; overnight = `from > to`; the browser never sees day GUIDs                                                                                                                                                                                                                                              |
| `BranchDelivery`     | `enableDeliveryAmountService`, `deliveryServiceAmount`, `maximumDeliveryDistance`                                                                                                                                                                                                                                                                                                  | amount non-nullable (0 when off), shown and entered with the restaurant's `Settings.currency`; distance non-nullable, metres in the API, shown in km (unit is an open question)                                                                                                                                                                                                                                                       |
| `DeliveryZone`       | `id`, `name`, `isExcluded`, `coordinates[{latitude, longitude}]`                                                                                                                                                                                                                                                                                                                   | view-only polygon on a map; one main zone per branch, excluded areas are separate rows; no fee, radius or minimum order; no write endpoint                                                                                                                                                                                                                                                                                            |
| `CurrentPlan`        | `productNameAr`, `productNameEn`, `isPaid`                                                                                                                                                                                                                                                                                                                                         | null when no subscription; read-only; no limits                                                                                                                                                                                                                                                                                                                                                                                       |
| `MenuCounts`         | `items`, `categories`                                                                                                                                                                                                                                                                                                                                                              | read-only                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `Device`             | `id`, `name`, `appType` (`Pos`, `Kds`), `deviceType` (`Mobile`, `Pc`), `model?`, `os?`, `osVersion?`, `appVersion?`, `lastSeenAt?`, `isActive`, `activatedAt?`, `deactivatedAt?`                                                                                                                                                                                                   | rename and deactivate only; `isActive` is derived by the backend (a device token exists), not a stored flag, so a deactivated device is inactive with `deactivatedAt` set and no token involved on the client                                                                                                                                                                                                                         |
| `Financials`         | `from`, `to`, `currency`, `shifts[]`, `expenses[]`, `totals {shiftCount, totalSales, expensesTotal}`, `isTruncated`                                                                                                                                                                                                                                                                | read-only, own period filter; money in the restaurant's currency (`money` pipe, every amount incl. the totals); a shift is in the period by the **Cairo date of `openedAt`**; `totals` cover the **whole range** even when `isTruncated` (the 1000-row cap) so they can exceed the sum of the listed rows                                                                                                                             |
| `Shift`              | `id`, `branchId`, `branchNameAr`, `branchNameEn`, `status` (`Open`, `Closed`, `PendingApproval`), `openedByName`, `openedAt`, `closedAt?`, `openingCash`, `closingCash?`, `expectedCash?`, `difference?`, `differenceNote?`, `cashSales`, `nonCashSales`, `reviewedByName?`, `reviewedAt?`                                                                                         | `closedAt`, `closingCash`, `expectedCash`, `difference` (and `differenceNote`, review fields) are null while `Open` and shown as a dash, never computed; `difference` is shown as stored (counted - expected, negative = shortage), never recomputed; no closer field; review note not exposed                                                                                                                                        |
| `Expense`            | `id`, `date` (Cairo `yyyy-MM-dd`), `categoryName?`, `amount`, `notes?`                                                                                                                                                                                                                                                                                                             | date is the created date; no receipt image                                                                                                                                                                                                                                                                                                                                                                                            |

**Never present in any DTO, store, mock, template or log**: payment provider credentials, KYC data, device tokens and token hashes, IP addresses, MAC addresses, `networkInfo`, custom script content, raw payment provider payloads, PIN codes, phone / mobile / `national_id` of users, customers' personal data. A Jest test checks the details mapper and mock data against this list.

### Support request (edit grant) (P6)

| Field                                                    | Type                                                           | Rule                                                                                                                                                   |
| -------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `id`, `number`                                           | GUID, int                                                      |                                                                                                                                                        |
| `restaurantId`, `restaurantNameAr?`, `restaurantNameEn?` |                                                                | list items carry them flat; the detail has a `restaurant {id, nameAr, nameEn}` object                                                                  |
| `message`                                                | string                                                         | owner's plain text, up to 2000 chars; never rendered as HTML                                                                                           |
| `complainType`                                           | `suggestion`, `complaint`, `support`                           | closed server enum, never null for new grants; the UI shows a label per value and a neutral label for an unknown or missing value (never the raw text) |
| `createdAt`, `expiresAt`                                 | instants                                                       | `expiresAt = createdAt + 168 h`                                                                                                                        |
| `status`                                                 | `New` (gray), `InProgress` (yellow), `Done` (green), `Expired` | `Expired` is derived (`now >= expiresAt`, not Done), never stored by a job                                                                             |
| `isUrgent`                                               | bool                                                           | `New` or `InProgress`, not expired, less than 24 h left (red)                                                                                          |
| `holder`                                                 | `{id, name}` or null                                           | null while New; set by Start, changed by TakeOver                                                                                                      |
| `startedAt?`, `completedAt?`                             | instants                                                       | `startedAt` is not changed by takeovers                                                                                                                |
| `version`                                                | int                                                            | compare-and-set token                                                                                                                                  |
| `permissions`                                            | `{canStart, canContinue, canTakeOver, canComplete}`            | on the detail only, computed for the caller; UI uses it only to show or hide                                                                           |
| `serverNow`                                              | instant                                                        | on list and detail responses; feeds `ServerClock`; time remaining = `expiresAt - serverNow`                                                            |

`GrantsAllPage` = paging shape plus `tabCounts {all, red, expired, new, inProgress, done}` and `serverNow`. `GrantsNew` = `{serverNow, items}` (not paged).

`ChangeEntry`: `id`, `kind` (`Change`, `Start`, `TakeOver`, `Complete`), `area?` (`Basics`, `OrderingSettings`, `Settings`, `Branch`, `Device`), `subArea?` (`Logo`; `Info`, `WorkingHours`, `Location`, `Delivery`), `action?` (`Updated`, `Renamed`, `Deactivated`), `targetNameAr?`, `targetNameEn?`, `actor {id, name}`, `at`, `takeOver {fromId, fromName, toId, toName}?`. `area`, `subArea`, `action` may gain values (generic label fallback). There are no before/after values and no field-level diff.

`ChangesPage` (**paged**, `Grants/{id}/Changes`): the **flat** wrapper `{ serverNow, grantId, number, items: ChangeEntry[], pageNumber, pageSize, totalCount }` (no nested `changes` object), `pageSize` 1..50 (default 50). Order is `at` ascending (oldest on page 1, newest on the last page); the UI shows newest first by reading pages from the last backwards and reversing within each page (or loading all pages up to about 500 entries with a notice). A test covers more than 50 entries.

`EditResponse<T>`: `{ section: T, expiresAt }` returned by every edit endpoint; `section` has the same shape as the matching part of `RestaurantDetails` (`basics`, `orderingSettings`, `settings`, a whole `branch`, a `device`; the logo call returns `{logoUrl}`).

### Lookups (reference data)

| Entity       | Fields                                                                               | Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LookupItem` | `code`, `nameAr`, `nameEn`                                                           | all non-null strings; `code` is the stable key sent and received                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `Lookups`    | `cuisines: LookupItem[]`, `priceRanges: LookupItem[]`, `businessTypes: LookupItem[]` | from `GET SuperAdmin/Lookups` (dashboards #4), loaded once per session, ETag/304 = use cache; the UI keeps a code-to-label map (current language first) and shows the **raw code** when a code is missing; Basics dropdowns use `cuisines` and `priceRanges`, `businessTypes` is read-only labelling. **Order**: `cuisines` sorted by `nameEn` ascending, `priceRanges` cheapest first, `businessTypes` in seed order (the mock sorts the same way). Real values: see "Lookups (seed values)" below |

## Lookups (seed values)

Read from `ja3an.be.system` `origin/main` (read-only): `Infrastructure/DataSeeding/CuisineSeeder.cs` (21 cuisines, table `cuisines`), `PriceRangeDetailsSeeder.cs` (list `PriceRange`) and `BusinessTypeSeeder.cs` (list `BusinessType`), the last two stored as `lookup_details` rows. These are the exact values the mock `SuperAdmin/Lookups` returns (the `Lookups` contract endpoint is [dashboards #4](contracts/superadmin-dashboards-api.md)). `code` is the key sent and received; `nameAr` = `name_ar`, `nameEn` = `name`. The tables below list the seed rows in seed order; the endpoint (and the mock) returns `cuisines` **sorted by `nameEn` ascending**, `priceRanges` cheapest first and `businessTypes` in the order shown. The browser builds a code-to-label map from the response and falls back to the raw code for any code that is not in it.

### Cuisines (21)

| `code`           | `nameEn`         | `nameAr`     |
| ---------------- | ---------------- | ------------ |
| `EGYPTIAN`       | Egyptian         | مصري         |
| `AMERICAN`       | American         | أمريكي       |
| `ITALIAN`        | Italian          | إيطالي       |
| `FRENCH`         | French           | فرنسي        |
| `LEBANESE`       | Lebanese         | لبناني       |
| `SYRIAN`         | Syrian           | سوري         |
| `PALESTINIAN`    | Palestinian      | فلسطيني      |
| `JORDANIAN`      | Jordanian        | أردني        |
| `IRAQI`          | Iraqi            | عراقي        |
| `YEMENI_HADRAMI` | Yemeni / Hadrami | يمني / حضرمي |
| `SAUDI`          | Saudi            | سعودي        |
| `TURKISH`        | Turkish          | تركي         |
| `GREEK`          | Greek            | يوناني       |
| `MOROCCAN`       | Moroccan         | مغربي        |
| `SUDANESE`       | Sudanese         | سوداني       |
| `CHINESE`        | Chinese          | صيني         |
| `JAPANESE`       | Japanese         | ياباني       |
| `KOREAN`         | Korean           | كوري         |
| `INDIAN`         | Indian           | هندي         |
| `THAI`           | Thai             | تايلاندي     |
| `MEXICAN`        | Mexican          | مكسيكي       |

### Price ranges (4, cheapest first)

| `code` | `nameEn`  | `nameAr` |
| ------ | --------- | -------- |
| `$`    | Cheap     | رخيص     |
| `$$`   | Moderate  | متوسط    |
| `$$$`  | Expensive | غالي     |
| `$$$$` | Luxury    | فاخر     |

### Business types (4, read-only in the portal)

| `code`         | `nameEn`      | `nameAr`   |
| -------------- | ------------- | ---------- |
| `Restaurant`   | Restaurant    | مطعم       |
| `CloudKitchen` | Cloud Kitchen | مطبخ سحابي |
| `Individual`   | Individual    | فردي       |
| `Cafe`         | Cafe          | مقهى       |

## Validation rules (browser, before calling the API; the server repeats all of them)

Constrained field rules live **here**. Each rule group has a stable heading so tasks can cite it as `data-model.md Validation rules > <section>` (for example `data-model.md Validation rules > Basics`), and the entity tables above carry `Entity.field` names that point to these groups (for example `Basics.callCenterNumber` is governed by `Validation rules > Basics`). When a task needs a length, format or range, it cites the heading below rather than restating the number.

### Period

See the Period entity: custom needs both dates; presets as defined there; the custom range obeys `from <= to`, `to <= today(Cairo)`, at most 366 days.

### Sales selection

Branch picks only with exactly one restaurant; picks dropped when the selection changes; selection limited to the selected currency. The search box filters `RestaurantOption` rows **in the browser** (see `SalesSelection`); it never calls the server.

### Users filters

`userType` choices exclude customers; the sign-up date range needs both ends or none, `to <= today(Cairo)` (the date picker's maximum is the Cairo today); the search text is trimmed, at most 100 characters, and whitespace-only means no filter.

### Restaurant list search

The `q` of `Restaurants/List` is trimmed, at most 100 characters, whitespace-only means no filter.

### Basics

Applies **only to the fields whose value the user changed** (the server applies the same rule against the stored values), so legacy values (a short hotline, a non-`https` link, a short name) can stay untouched and the restaurant can still be saved.

- `nameAr`, `nameEn`: each 2..100 characters; at least one of the two is required (checked when either name changed).
- `descriptionAr`, `descriptionEn`: max 1000 characters.
- `callCenterNumber`: `+` followed by 7..16 digits, or empty.
- `cuisine`, `priceRange`: chosen from the `Lookups` lists (codes); a stored code that is not in the list is shown raw and stays valid while unchanged.
- Social links (`facebook`, `instagram`, `x`, `youtube`, `snapchat`, `tiktok`): `https` URL, max 300 characters, empty clears it.
- `domain`, `subdomain`, `businessType`: never sent.
- Shape on save: all fields are sent (full replace); the request nests the links under `socialLinks{...}` and sends `cuisine` / `priceRange` as codes; reads and responses are flat.

### Ordering settings

`payFirstHoldMinutes` 5..240; `PayFirst` only while online payment is on; when both delivery and pickup are off the user must confirm "menu only" (`confirmMenuOnly` true, otherwise false).

### Logo

One file, JPG or PNG only (no webp), at most 2 MB; no pixel limit. The returned `logoUrl` is opaque and never modified.

### Settings

`currency` one of `EGP`, `USD`, `SAR`; `enableTax`, `enableOnlinePayment`, `enableCashOnDelivery`, `restaurantUnderConstruction` booleans; turning online payment off while payment timing is `PayFirst` is blocked; the tax rate is displayed as 14 and never sent. (Settings are shown and edited in the Settings section, not in Basics.)

### Branch info

`nameAr`, `name` 2..100; `address`, `addressAr` max 300; `phoneNumber`, `alternativePhoneNumber` `+` and 7..16 digits (or empty); the four branch flags always sent; city, governorate, country, main, disabled never sent.

### Working hours

Exactly 7 rows (SAT..FRI), each day once; `from` and `to` are both empty or both set (`HH:mm`); both empty with 24 hours off = closed; `is24Hours` true requires both times empty; `from != to`; `from > to` is allowed and shown as overnight; saving always sends all 7 days.

### Branch location

`latitude` -90..90 and `longitude` -180..180, both finite, and the point must be inside Egypt. The same rule applies whether the point comes from a map click or from the typed fields. The browser pre-checks the **backend's exact bounding box** (copied from `EgyptBoundary` in `ja3an.be.system` `origin/main`) and refuses to save a point outside it:

| Constant        | Value |
| --------------- | ----- |
| `MIN_LONGITUDE` | 24.6  |
| `MAX_LONGITUDE` | 37.0  |
| `MIN_LATITUDE`  | 21.9  |
| `MAX_LATITUDE`  | 31.8  |

Edge semantics: **inclusive** on all four edges (`lon >= 24.6 && lon <= 37.0 && lat >= 21.9 && lat <= 31.8`); `NaN` and infinite values are outside. Tests cover the four edges (inside), a point just outside each edge (24.5999, 37.0001, 21.8999, 31.8001) and a swapped latitude/longitude pair.

This box is only **stage 1** of the backend check. Stage 2 tests the point against Egypt's national border polygon (embedded WKT, border and coastline included, not available to the browser), so a point inside the box can still be rejected by the server (`OutsideEgypt`). The server is authoritative; the browser maps its `OutsideEgypt` error exactly like the pre-check. Open question: whether the border polygon should also be shipped to the browser (the box alone is the closest client check). The map click and marker are UI interaction only, not part of the data model. The save always re-sends the branch's current `address` and `addressAr`.

### Delivery

`deliveryServiceAmount >= 0`, and `> 0` when the fee is on (send 0 when off); `maximumDeliveryDistance > 0`, entered in km and sent in metres.

### Device name

Required, trimmed, 1..60 characters. Deactivate asks for confirmation and states that sessions end immediately and the device can only be used again with a new activation code.

### Delivery zones

No delivery-zone validation exists (view-only).

## State changes

### Support request status (server authoritative)

| From              | Event                    | To                          | Who / guard                                                                                                                                             |
| ----------------- | ------------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New               | Start                    | InProgress                  | any platform user; not expired, not done; compare-and-set on `version`; sets holder; one winner on a race                                               |
| InProgress        | Start by the holder      | InProgress                  | replay: returns the current detail, no new entry                                                                                                        |
| InProgress        | TakeOver                 | InProgress (holder changes) | any platform user except the holder; `expectedHolderId` and `version` must match; audit entry; notifies the previous holder only; validity not extended |
| InProgress        | Edit calls               | InProgress                  | current holder only; not expired; each writes a change entry                                                                                            |
| InProgress        | Complete                 | Done                        | holder only; compare-and-set on `version`; closes the grant                                                                                             |
| Done              | Complete by the holder   | Done                        | replay                                                                                                                                                  |
| New or InProgress | time reaches `expiresAt` | Expired                     | derived; edit mode ends; further changes rejected                                                                                                       |
| Done, Expired     | none                     | terminal                    | changes list is shown                                                                                                                                   |

A lapsed restaurant subscription never blocks any transition or edit. Urgent (red) is a flag on New and InProgress when less than 24 h remain; the "1 day left" notification is sent once; Done never turns red. Conflict codes (HTTP 409, Result body): `Grant.AlreadyStarted`, `Grant.AlreadyDone`, `Grant.Expired`, `Grant.HolderChanged`, `Grant.AlreadyHolder`, `Grant.NotInProgress`, `Grant.StaleVersion`; `Grant.NotHolder` is 403; `Grant.NotFound` and `Grant.TargetNotFound` are 404; `Grant.ReadOnlyField` is 400. A stale version makes the UI refetch the grant.

### Table placement and order (the server decides; the client ticks text and triggers a refetch)

- Placement, urgency and expiry are decided by the server from `createdAt`, `expiresAt`, `status` and its own clock, with **absolute durations** (72 h, 24 h, 168 h) independent of Cairo DST and of the viewer's clock. The client never moves a row or recolours it: it only ticks the displayed time remaining (`expiresAt - serverNow`) and, when a visible row crosses a boundary by `serverNow`, triggers one coalesced refetch.
- **New requests** table: created less than 72 h ago and status New or InProgress.
- **All requests** table: status Done, or created 72 h ago or earlier (any status).
- All-table order: red (soonest expiry first), Expired, New, InProgress, Done; ties newest first then id.
- Tabs: All, Red, Expired, Gray, Yellow, Green; counts come from the server and cover Table 2 members only; inside it each request is in exactly one of Red, Expired, Gray, Yellow, Green.
- The 3-day table rule and the 7-day validity are independent.

### Sales line selection (server rule, reproduced in the mock only)

| Selected restaurants | Lines                                                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 0                    | top 4 restaurants by net sales (only those with sales), plus one average line for all other restaurants with sales |
| 1                    | that restaurant only, scoped to the picked branches if any (shown even with zero sales)                            |
| 2 to 4               | one line each, no average                                                                                          |
| more than 4          | top 4 of the selection by net sales, plus one average line for the remaining selected restaurants with sales       |

The average is per restaurant and excludes restaurants with zero sales in the period (`averageOf`; no average line when 0). Ranking is by net sales over the whole period, ties by name then id. All restaurants are of the selected currency. **This rule lives in the mock only** (the mock's sales generator picks the lines and is covered by mock tests); the server returns the lines to draw and **the page renders `series` as received** with no selection logic of its own (kind `average` drawn dashed). Zero-sales restaurants are never in the top 4 when none is selected but are present when 1 to 4 are selected.

### Edit mode (UI)

`idle` -> `editing` (grant InProgress, caller is holder, not expired) -> `ended` on Done, expiry, takeover by someone else, or leaving. Each section: `pristine` -> `dirty` -> `saving` -> `saved` or `error`. Any `dirty` or `saving` section blocks leaving without confirmation. Edit mode has no plan-limit state and no zone-editing state; the working-hours and location sections save as a whole.

### Page and card load state (UI)

`idle` -> `loading` -> `ready` or `error`; a reload keeps the previous data dimmed; a failed reload over ready data keeps the old data and shows an error with Retry. Each card is independent; `PlanSummary` and the plan filter of the users table have their own long-timeout, skeleton and Retry.

## Store-level invariants (covered by Jest)

- A filter change cancels the previous in-flight request of the same card.
- No store exposes a customer record.
- Selection sets stay synchronised between search and filter; changing the currency drops restaurants of another currency.
- `PlanSummary` loads independently: a slow or failing `PlanSummary` never delays or blocks `UsersSummary`, `SignUps` or the table, and the table only waits on its own plan filter.
- Table 1 and Table 2 membership, order and tab counts are **server-authoritative**. "Without a reload" means **without the user reloading the page**: when a row on screen crosses a boundary (1 day left, 3 days old, 7 days) as computed from `ServerClock`, the store triggers **one coalesced refetch** of the affected tables and counts. The same coalesced reload runs on an inbox ping, tab visibility regained, MQTT reconnect, and after the user's own Start, TakeOver or Complete.
- Edit calls always carry `grantId` and never a `restaurantId`.
- Language change reloads server-localized notification text.
- No Session exists for a non-platform login, and the issued refresh token is revoked.
- Dates, times and numbers render with Latin digits in both languages.

## Field-to-contract traceability

D = dashboards contract (`superadmin-dashboards-api.md`), G = grants contract (`superadmin-grants-api.md`), N = existing notifications endpoints (documented in G), L = existing `api/User/Login`.

| UI entity                                                                                                                              | Endpoint(s)                                                                                                                             |
| -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Session                                                                                                                                | L `POST api/User/Login` (`accessToken`, `refreshToken`, `userId`, `name`, `email`, `roles`, `permissions`), existing refresh and logout |
| ApiError                                                                                                                               | `Result<T>` and status table, D Conventions and G Conventions                                                                           |
| Period                                                                                                                                 | query/body `from`, `to` on D 1, 2, 8, 9, 10, 12; `signedUpFrom/To` on D 13                                                              |
| NotificationItem                                                                                                                       | N `GetMy`, `GetMyLatest`, `GetMyUnreadCount`, `MarkAsRead/{id}`, `MarkAllAsRead`                                                        |
| RevenueSummary                                                                                                                         | D 1 `Revenue/Summary`                                                                                                                   |
| RevenueSeries                                                                                                                          | D 2 `Revenue/Series`                                                                                                                    |
| RestaurantOption, BranchOption                                                                                                         | D 3 `Restaurants/Options` (search and filters are client-side over it; there is no search endpoint), D 6 `Restaurants/{id}/Branches`    |
| LookupItem, Lookups                                                                                                                    | D 4 `SuperAdmin/Lookups`                                                                                                                |
| SalesRequest, SalesResult                                                                                                              | D 9 `POST Dashboard/RestaurantsSales`                                                                                                   |
| UsersSummary, SignUpPoint, UserRow, UsersQuery                                                                                         | D 10 `Users/Summary`, D 12 `Users/SignUps`, D 13 `Users/Search`                                                                         |
| PlanSummary                                                                                                                            | D 11 `Users/PlanSummary`                                                                                                                |
| RestaurantListItem                                                                                                                     | D 5 `Restaurants/List`                                                                                                                  |
| RestaurantDetails (Basics, OrderingSettings, Settings, Branch, WorkDay, BranchDelivery, DeliveryZone, CurrentPlan, MenuCounts, Device) | D 7 `Restaurants/{id}/Details`                                                                                                          |
| Financials, Shift, Expense                                                                                                             | D 8 `Restaurants/{id}/Financials`                                                                                                       |
| Support request, GrantsAllPage                                                                                                         | G 1 `Grants/New`, G 2 `Grants/All`, G 3 `Grants/{id}`                                                                                   |
| Start, TakeOver, Complete                                                                                                              | G 4, G 5, G 6 (body `version`; TakeOver also `expectedHolderId`)                                                                        |
| ChangeEntry, ChangesPage                                                                                                               | G 7 `Grants/{id}/Changes` (paged)                                                                                                       |
| Edit: Basics, OrderingSettings, Logo, Settings                                                                                         | G 8, G 9, G 10, G 11                                                                                                                    |
| Edit: Branch info, WorkingHours, Location, Delivery                                                                                    | G 12, G 13, G 14, G 15                                                                                                                  |
| Edit: device rename, deactivate                                                                                                        | G 16, G 17                                                                                                                              |

Fields marked "backend work implied" in the contracts (UI depends on them; mocks provide them, backend must be confirmed):

- D 5, 7: `planNameAr/En`, `isPaid`, `currentPlan` come from Kill Bill through the existing subscription lookup (cached about 5 minutes); `PlanSummary` and the `plan` filter of D 13 use the same lookup over all restaurants (slow path, no local mirror).
- D 7: delivery zone `name` is not verified as a stored column (confirm or drop); `menuCounts` active/deleted filters are not defined; `maximumDeliveryDistance` unit (metres assumed); `workSchedule` GUID-to-day-code mapping and 7-row fill; derived device `isActive`; whitelist DTO that never serialises MAC, IP, `networkInfo`, token hash.
- D 8: `cashSales` and `nonCashSales` (derived through `ShiftCashService`), the 1000-row cap with `isTruncated`, expense `date` from the created date in Cairo.
- D 1, 2: `failedPaymentAttempts` date column of the payment sessions is chosen by the backend (open question); `totalInclVat = SUM(amount)`, `totalExclVat = SUM(subtotal)`, `vatAmount = SUM(tax_amount)` (stored per-payment values, per-payment rounding; the same sums per bucket in the series), never `Round(total / 1.14)`.
- D 5, 13: server Arabic normalisation helper for `q` (the browser's client helper for the Options search must implement the same algorithm); D 3: returns all restaurants (active and inactive) with `isActive`, ETag/304 and the 200-restaurant assumption; D 4: the new `SuperAdmin/Lookups` endpoint (cuisines table plus `PriceRange` / `BusinessType` lookup lists, ETag/304).
- D 9: new platform-wide sales function (currency filter, top 4 plus average, hourly buckets for a single day); `totals {sales, netSales, restaurantCount}` over the **whole selection** (all restaurants of the currency when none selected; `restaurantCount` includes zero-sales restaurants). **Contract risk (FR-029)**: the line-selection rule (top 4 by net sales, tie-break, average over non-zero restaurants, constant divisor) exists only on the server, the page renders `series` as received, so the real function needs its own tests; the mock reproduces the rule.
- D 2, 12: server-side `granularity` and week/month bucket clamping.
- D (all), G (all) field-error codes: the property names used as `validationErrors[].code` (listed in each contract, "Field error codes") must be confirmed against the real validators; list: `from`, `to`, `currency`, `restaurantIds`, `branchIds`, `userType`, `roles`, `plan`, `signedUpFrom`, `signedUpTo`, `q`, `pageNumber`, `pageSize` (D); Basics fields, ordering fields, `nameAr`, `name`, `address`, `addressAr`, `phoneNumber`, `alternativePhoneNumber`, working-hours rows (`days`), `latitude`, `longitude`, `deliveryServiceAmount`, `maximumDeliveryDistance`, device `name` (G).
- G (all): grants table, number sequence, one-open-grant index, restaurant-side creation path, grant-scoped service layer, `version` compare-and-set, `value.holder` on holder failures, 409 mapped to the Result body, string enum converters, the paging shape, audit row with grant number and platform-only filtering.
- G 8: Basics validators (new, **applied only to fields whose value changed versus the stored one**), cuisine and price range code-to-id resolution against the Lookups lists, social links merged into the Basics command; G 10: exact `Error.Restaurant.Logo.*` code strings; G 11: currency list validator; G 13: day-code mapping; G 14: how the `OutsideEgypt` failure is surfaced (validator message `Error.Branch.Location.OutsideEgypt`; code versus field error to confirm); the server also runs a border-polygon check after the bounding box; G 16: new rename-only command; G 16, 17: `Device.NotFound` mapped to `Grant.TargetNotFound`.
- N: three new notification categories (migration), `NotificationTargets` extended for `superadmin:support-requests/{id}`, ar+en pairs, and the 5-minute expiry sweeper.

UI fields that could not be mapped to any contract field: none.
