# Endpoint numbering (consolidated)

One table for every numbered endpoint of the super admin portal. The numbers are stable: a retired endpoint keeps its number and is never reused.

**Totals: 40 numbered = 30 original (D1-D13 and G1-G17) + 10 proposed (#31 to #40). Endpoint D9 `RestaurantsSales` is RETIRED (the backend does not build it), so 39 are live (originally 30; #9 retired = 29 live from the original set, plus the 10 proposed).**

_Last updated 2026-12-02._ **"No `Idempotency-Key`" applies to the super-admin API only.** The restaurant-side `CreateSupport` endpoint (not a super-admin screen, not called by this portal) accepts an OPTIONAL `Idempotency-Key` header (absent = current behaviour) and returns `number` in its response (backend decision, 2026-12-02). **Paging rule for every paged list** (`Restaurants/List` D5, `Users/Search` D13, `Revenue/DataQuality/{code}/Items` #40, `Grants/All`, `Grants/{id}/Changes`): integer `pageSize` 1..50 and `pageNumber >= 1`, anything else is 400 `SuperAdmin.Paging.Invalid`; the portal UI offers 10, 20 or 50. `Restaurants/Options` returns `currency: string | null` (no default EGP; a restaurant without a currency is excluded from every currency-specific dashboard).

Files: [superadmin-dashboards-api.md](superadmin-dashboards-api.md) (D), [superadmin-grants-api.md](superadmin-grants-api.md) (G), and the proposed contracts in [proposed/](proposed/). The `file:line` references are the section headings (line numbers move when a file is edited; the headings are the anchor).

## Original 30

### D: dashboards contract (`superadmin-dashboards-api.md`)

| #   | Method and path                              | Contract (file:line)                         | Status                                                                    |
| --- | -------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------- |
| D1  | GET `SuperAdmin/Revenue/Summary`             | `superadmin-dashboards-api.md:116`           | Live                                                                      |
| D2  | GET `SuperAdmin/Revenue/Series`              | `superadmin-dashboards-api.md:152`           | Live                                                                      |
| D3  | GET `SuperAdmin/Restaurants/Options`         | `superadmin-dashboards-api.md:206`           | Live                                                                      |
| D4  | GET `SuperAdmin/Lookups`                     | `superadmin-dashboards-api.md:239`           | Live                                                                      |
| D5  | GET `SuperAdmin/Restaurants/List`            | `superadmin-dashboards-api.md:276`           | Live                                                                      |
| D6  | GET `SuperAdmin/Restaurants/{id}/Branches`   | `superadmin-dashboards-api.md:317`           | Live                                                                      |
| D7  | GET `SuperAdmin/Restaurants/{id}/Details`    | `superadmin-dashboards-api.md:342`           | Live                                                                      |
| D8  | GET `SuperAdmin/Restaurants/{id}/Financials` | `superadmin-dashboards-api.md:491`           | Live                                                                      |
| D9  | POST `SuperAdmin/Dashboard/RestaurantsSales` | `superadmin-dashboards-api.md:557` (retired) | **RETIRED, not built** (replaced by #32 to #36)                           |
| D10 | GET `SuperAdmin/Users/Summary`               | `superadmin-dashboards-api.md:582`           | Live                                                                      |
| D11 | GET `SuperAdmin/Users/PlanSummary`           | `superadmin-dashboards-api.md:618`           | Live                                                                      |
| D12 | GET `SuperAdmin/Users/SignUps`               | `superadmin-dashboards-api.md:642`           | Live                                                                      |
| D13 | GET `SuperAdmin/Users/Search`                | `superadmin-dashboards-api.md:666`           | Live (`ownerId`, `restaurantCount`, `pageSize` 1..50, no sort parameters) |

### G: grants contract (`superadmin-grants-api.md`)

| #   | Method and path                                                    | Contract (file:line)           | Status |
| --- | ------------------------------------------------------------------ | ------------------------------ | ------ |
| G1  | GET `SuperAdmin/Grants/New`                                        | `superadmin-grants-api.md:131` | Live   |
| G2  | GET `SuperAdmin/Grants/All`                                        | `superadmin-grants-api.md:173` | Live   |
| G3  | GET `SuperAdmin/Grants/{id}`                                       | `superadmin-grants-api.md:238` | Live   |
| G4  | POST `SuperAdmin/Grants/{id}/Start`                                | `superadmin-grants-api.md:287` | Live   |
| G5  | POST `SuperAdmin/Grants/{id}/TakeOver`                             | `superadmin-grants-api.md:331` | Live   |
| G6  | POST `SuperAdmin/Grants/{id}/Complete`                             | `superadmin-grants-api.md:350` | Live   |
| G7  | GET `SuperAdmin/Grants/{id}/Changes`                               | `superadmin-grants-api.md:367` | Live   |
| G8  | PUT `SuperAdmin/Grants/{grantId}/Restaurant/Basics`                | `superadmin-grants-api.md:482` | Live   |
| G9  | PUT `SuperAdmin/Grants/{grantId}/Restaurant/OrderingSettings`      | `superadmin-grants-api.md:509` | Live   |
| G10 | POST `SuperAdmin/Grants/{grantId}/Restaurant/Logo`                 | `superadmin-grants-api.md:528` | Live   |
| G11 | PUT `SuperAdmin/Grants/{grantId}/Restaurant/Settings`              | `superadmin-grants-api.md:544` | Live   |
| G12 | PUT `SuperAdmin/Grants/{grantId}/Branches/{branchId}/Info`         | `superadmin-grants-api.md:564` | Live   |
| G13 | PUT `SuperAdmin/Grants/{grantId}/Branches/{branchId}/WorkingHours` | `superadmin-grants-api.md:591` | Live   |
| G14 | PUT `SuperAdmin/Grants/{grantId}/Branches/{branchId}/Location`     | `superadmin-grants-api.md:625` | Live   |
| G15 | PUT `SuperAdmin/Grants/{grantId}/Branches/{branchId}/Delivery`     | `superadmin-grants-api.md:650` | Live   |
| G16 | PUT `SuperAdmin/Grants/{grantId}/Devices/{deviceId}/Name`          | `superadmin-grants-api.md:667` | Live   |
| G17 | POST `SuperAdmin/Grants/{grantId}/Devices/{deviceId}/Deactivate`   | `superadmin-grants-api.md:683` | Live   |

## Proposed: #31 to #40

All are `PlatformAdministration` reads except #38 and #39 (`ManagePlatformUsers`, held by SystemOwner, SystemAdmin and SystemSupport for now; product confirms or narrows it before production). #38 refuses PlatformUser targets for now (403 `SuperAdmin.Users.ResetNotAllowed`) until the Keycloak realm for platform users is confirmed. "Proposed" means outside the 30 original endpoints; the backend decisions are already applied in the files.

| #   | Method and path                                   | Phase | Contract (file:line)                              | Status                      |
| --- | ------------------------------------------------- | ----- | ------------------------------------------------- | --------------------------- |
| 31  | GET `SuperAdmin/Revenue/DataQuality`              | n/a   | `proposed/data-quality-page.md` (12 checks)       | Proposed, decisions applied |
| 32  | GET `SuperAdmin/Dashboard/Overview`               | 1     | `proposed/dashboard-platform.md:84`               | Proposed, decisions applied |
| 33  | GET `SuperAdmin/Dashboard/Operations`             | 2     | `proposed/dashboard-platform.md:200`              | Proposed, decisions applied |
| 34  | GET `SuperAdmin/Dashboard/Heatmap`                | 2     | `proposed/dashboard-platform.md:218`              | Proposed, decisions applied |
| 35  | GET `SuperAdmin/Dashboard/TopItems`               | 2     | `proposed/dashboard-platform.md:233`              | Proposed, decisions applied |
| 36  | GET `SuperAdmin/Dashboard/RestaurantsRanking`     | 1     | `proposed/dashboard-platform.md:177`              | Proposed, decisions applied |
| 37  | GET `SuperAdmin/Users/Owners/{id}`                | n/a   | `proposed/users-split.md:35`                      | Proposed, decisions applied |
| 38  | POST `SuperAdmin/Users/{id}/ResetPassword`        | n/a   | `proposed/users-split.md:71`                      | Proposed, decisions applied |
| 39  | PUT `SuperAdmin/Users/{id}/PlatformRole`          | n/a   | `proposed/users-split.md:96`                      | Proposed, decisions applied |
| 40  | GET `SuperAdmin/Revenue/DataQuality/{code}/Items` | n/a   | `proposed/data-quality-page.md` (common item DTO) | Proposed, decisions applied |

**Data quality page:** #31 and #40 are consumed by the standalone Data quality page (`/data-quality`, own sidebar item), no longer by the Revenue page, and the contract is extended in [proposed/data-quality-page.md](proposed/data-quality-page.md). #31 returns TWELVE checks, always all, in a fixed order (`taxMismatch`, `taxRateNot14`, `restaurantMissing`, `paidWithoutPaidAt`, `nonEgpOrEmptyCurrency`, `duplicateInvoiceRows`, `pendingTooLong`, `addonPurchaseStuck`, `paidSessionWithoutPayment`, `webhookEventFailed`, `scheduledChangeNotApplied`, `cancellationStuck`), each with `severity`, `group`, `scope`, `entity`, `count` and a never-null `amountAffected`, plus `generatedAt`; #40 returns one common item DTO (an `entity` of `payment`, `session`, `addonPurchase`, `webhookEvent`, `scheduledChange` or `cancellation`, separate nullable id fields, nullable `restaurantId` / `restaurantName`). Thresholds: `paidSessionWithoutPayment` grace 10 minutes after closing; `webhookEventFailed` Failed over 2 hours or Received over 1 hour (a webhook event has no restaurant); `scheduledChangeNotApplied` 60 minutes (provisional); `cancellationStuck` grace 10 minutes or 3+ attempts (the only new WARNING). The API never returns a payload, an error text or a `failure_reason`, and `amountAffected` is never summed across checks (the same payment can sit behind several checks). The page SHOWS nine (`restaurantMissing`, `paidWithoutPaidAt`, `duplicateInvoiceRows`, `pendingTooLong`, `addonPurchaseStuck`, `paidSessionWithoutPayment`, `webhookEventFailed`, `scheduledChangeNotApplied`, `cancellationStuck`): `taxMismatch`, `taxRateNot14` and `nonEgpOrEmptyCurrency` are removed from the page (all three are still returned; the single list is `HIDDEN_CHECK_CODES` in `src/app/pages/data-quality/data-quality.hidden-checks.ts`). **Final backend behaviour** (details in the proposed file): the response is `Result<T>` and the data is under `value`; every Items field is serialized with nulls; rows without an invoice (session, add-on purchase, scheduled change) have `amount`/`subtotal`/`tax` = 0 (not null); payments sort by `paidAt ?? createdAt` desc then `id`; `paymentId` is null on session and purchase rows; default `pageNumber=1`, `pageSize=10`; `receivedAt` equals `createdAt` on webhook rows; validation order is code, then range, then paging (all-time checks validate the range too); paging and counting are in memory except `webhookEvent` (SQL); `amountAffected` is 0 for `webhookEventFailed` and `cancellationStuck`; add-on `kind` is `Branches`, `Mobile` or `Upgrade`; a Pending scheduled change with a Refunded payment is not flagged and a Failed one never self-heals; an Immediate cancellation with no date can stay stuck, an EndOfTerm one with no date is not flagged. Open backend items: a partial index on `webhook_event_logs` for `status <> 'Processed'`, and whether the scheduled-change applier runs after payment (the 60 minutes may change); see [proposed/data-quality-page.md](proposed/data-quality-page.md). The page has no period: it always sends the last 30 days ending today (Cairo). The route stays under `Revenue` for now and may move to `SuperAdmin/DataQuality`; both route strings live in one constant (`data-quality-routes.ts`). Both calls use the 60 s timeout and are never retried.

Phase applies to the platform dashboard only: phase 1 is the minimum for the Restaurants revenue page to show real numbers (#32, #36); phase 2 fills the remaining cards (#33, #34, #35).

## Not numbered

- `Restaurants/List` sorting (`sortBy` / `sortDir`) is ACCEPTED by the backend as additive parameters of D5 (no endpoint of its own), see [proposed/restaurants-list-sort.md](proposed/restaurants-list-sort.md). `Users/Search` has no sort parameters.
- The additive field `Revenue/Summary.failedAttempts` belongs to D1 (see `proposed/revenue-data-quality-and-failures.md`). `failedAttempts.retried` (final, 2026-12-02) = failed sessions in the period whose parent payment has `retry_count >= 2` (not distinct invoices).

## Backend decisions of 2026-12-05 (applied in the portal)

Errors and rules that cut across endpoints. The portal follows them; where a contract file above says otherwise for these items, this section wins.

| Topic                                       | Decision                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Multi-field 400 (all PUT edit routes)       | ONE field error: `error.code` is the property name and `validationErrors` is `[that]`. TWO OR MORE: `error.code` is `AggregateError`, `error.message` is "Multiple errors occurred.", the full list is in `validationErrors[]`. `hasValidationErrors` is true in both. The portal shows the inline field texts and no extra banner.                                                |
| `callCenterNumber` (#8 Basics)              | Digits only, 1 to 15 characters, or empty (`^[0-9]{1,15}$`). A `+` or a longer value is 400 with `error.code` and `validationErrors[].code` `callCenterNumber`. Branch `phoneNumber` is unchanged: `+` then 7 to 16 digits.                                                                                                                                                        |
| `payFirstHoldMinutes` (#9 OrderingSettings) | A whole number 5..240 is required on EVERY save, also when `paymentTiming` is `PayLater`. Null, missing or non-integer is 400 `payFirstHoldMinutes`. The portal always sends the stored or typed number, never null.                                                                                                                                                               |
| Branch write (#12 Info)                     | `isOnlineOrderingDisabled`, `isPickupDisabled` and `isDeliveryDisabled` are no longer sent (the backend accepts and ignores them; reads still return them). The edit form shows them read-only. `isBusy` is still sent.                                                                                                                                                            |
| Delivery (#15)                              | `deliveryServiceAmount` >= 0 always and > 0 when `enableDeliveryAmountService` is true. `maximumDeliveryDistance` is in metres, stored as received (the form types km and sends metres).                                                                                                                                                                                           |
| `Grant.NotHolder` 403                       | On the ten edit routes `value` is `{ holder, expiresAt }`; on Start, TakeOver and Complete `value` is the grant detail. The portal reads `value.holder` in both cases.                                                                                                                                                                                                             |
| A1 (Start after expiry)                     | Start by the current holder AFTER the grant expired is 409 `Grant.Expired` (expiry is checked before `Grant.AlreadyStarted`; the 200 replay exists only while the grant is unexpired). The edit routes on an expired grant also answer 409 `Grant.Expired`.                                                                                                                        |
| Order of lists                              | `Grants/New`: `createdAt` descending, then `id` ascending. `Grants/All` ties: `red` by `createdAt` ascending, every other group descending, `id` ascending last. `tabCounts` `{all, red, expired, new, inProgress, done}` do not depend on the tab or the paging. A bad `tab` is 400 with `error.code` `tab`.                                                                      |
| `Restaurants/List`                          | No plan or paid filter. `sortBy` is `name`, `branchCount` or `isActive`; `sortDir` is `asc` or `desc`; a bad value is 400 with `error.code` `sortBy` or `sortDir`. Default order: normalised name (`nameEn`, else `nameAr`), then `id` ascending. `GET SuperAdmin/Lookups` is a top-level route (not under `Restaurants/`).                                                        |
| `Users/Search`                              | `restaurantCount` is present on owner rows and ABSENT (not null) on staff and platform rows. `plan` is `paid` or `free`, else 400 `SuperAdmin.Validation.Failed`. `signedUpFrom`/`signedUpTo` give `SuperAdmin.Range.Invalid` or `SuperAdmin.Range.FutureDate` only (no 366-day cap). Another `userType` is 400 `SuperAdmin.Users.InvalidUserType`. `q` is at most 100 characters. |
| Nullable names (Details and PUT responses)  | `string \| null`: branch `nameAr`, `name`, `cityName`, `cityNameAr`, `governerateName`, `governerateNameAr`, `countryName`, `countryNameAr`; delivery zone `name`; device `name`; `currentPlan.productNameAr` and `productNameEn`. The portal shows a dash for each.                                                                                                               |

### Backend answers to the open questions (2026-12-05)

- **Branch Info (#12) names:** `name` and `nameAr` must be 2..100 characters on EVERY save; empty is 400 on the field. A branch with a null name therefore cannot be saved until the user types a valid name. The portal sends the untouched empty name as `''` and shows the backend's field error; it does not work around it (rare case).
- **Delivery (#15):** `deliveryServiceAmount` is stored exactly as sent; `0` is valid when `enableDeliveryAmountService` is false, and it must be > 0 when true. `maximumDeliveryDistance` must be > 0 with no other minimum (default 20000, read as metres).
- **`callCenterNumber` (#8):** validated only when the value differs from the stored one, so a legacy value with `+` sent unchanged is accepted.
- **`Grant.NotHolder` with no holder:** `value: { holder: null, expiresAt }` is a real shape (the mock already sends it).
- **Mock flag:** `sa.mock.resetEmailFail` (local-storage flag, set it to `true`) makes ResetPassword answer 503 with code `503`.

### ResetPassword (#38) and PlatformRole (#39)

- Order of checks, ResetPassword: permission, malformed id (400 `SuperAdmin.Validation.Failed`), 404 `SuperAdmin.Users.NotFound`, 409 `SuperAdmin.Users.CannotResetOwnPassword`, 403 `SuperAdmin.Users.ResetNotAllowed` (matrix; platform targets are refused for every actor), 409 `SuperAdmin.Users.NoIdentityAccount` (the target has no sign-in account), then 503.
- 503 on ResetPassword: `error.code` is `503`; the reset email could not be sent, nothing was audited, retry later. The HTTP interceptor maps every 5xx to `Server`, so the user-accounts HTTP service keeps this one apart (`ApiError` code `503`) and the portal shows a retry-later text. The mock simulates it with the local-storage flag `sa.mock.resetEmailFail`, and `NoIdentityAccount` with the seeded staff user "No Email Staff" and one seeded owner (the third owner in the list). Backend answer: it can happen to owners too (empty `identityProviderId`) and to staff when the realm is also empty.
- Order of checks, PlatformRole: permission, malformed id (400 `SuperAdmin.Validation.Failed`), 404, `NotPlatformUser`, `InvalidRole`, `LastSystemOwner`, `CannotChangeOwnRole`. Role names are exact and case-sensitive.

### Transport and timeouts

- `POST api/User/revokeToken` binds `refreshToken` from the QUERY string: the portal sends `POST User/revokeToken?refreshToken=<url-encoded>` with no body. `User/refreshToken` stays form data. The token is never logged.
- Kill Bill dependent figures can take more than 15 s and a failure is a 500 for the whole request, so `Restaurants/List`, `Restaurants/{id}/Details` and `Users/Owners/{id}` use `LONG_TIMEOUT` (60 s) and `SKIP_RETRY` (as `Users/PlanSummary` and a plan-filtered `Users/Search` already do). Each screen shows its own error with a Retry.
- ETag and CORS behaviour is the backend's decision: no portal change.

### Notifications

`support_request_new` and `support_grant_expiring` are written once per active, non-blocked, non-deleted platform user.
