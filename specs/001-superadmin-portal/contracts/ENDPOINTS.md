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

| #   | Method and path                                   | Phase | Contract (file:line)                                | Status                      |
| --- | ------------------------------------------------- | ----- | --------------------------------------------------- | --------------------------- |
| 31  | GET `SuperAdmin/Revenue/DataQuality`              | n/a   | `proposed/revenue-data-quality-and-failures.md:26`  | Proposed, decisions applied |
| 32  | GET `SuperAdmin/Dashboard/Overview`               | 1     | `proposed/dashboard-platform.md:84`                 | Proposed, decisions applied |
| 33  | GET `SuperAdmin/Dashboard/Operations`             | 2     | `proposed/dashboard-platform.md:200`                | Proposed, decisions applied |
| 34  | GET `SuperAdmin/Dashboard/Heatmap`                | 2     | `proposed/dashboard-platform.md:218`                | Proposed, decisions applied |
| 35  | GET `SuperAdmin/Dashboard/TopItems`               | 2     | `proposed/dashboard-platform.md:233`                | Proposed, decisions applied |
| 36  | GET `SuperAdmin/Dashboard/RestaurantsRanking`     | 1     | `proposed/dashboard-platform.md:177`                | Proposed, decisions applied |
| 37  | GET `SuperAdmin/Users/Owners/{id}`                | n/a   | `proposed/users-split.md:35`                        | Proposed, decisions applied |
| 38  | POST `SuperAdmin/Users/{id}/ResetPassword`        | n/a   | `proposed/users-split.md:71`                        | Proposed, decisions applied |
| 39  | PUT `SuperAdmin/Users/{id}/PlatformRole`          | n/a   | `proposed/users-split.md:96`                        | Proposed, decisions applied |
| 40  | GET `SuperAdmin/Revenue/DataQuality/{code}/Items` | n/a   | `proposed/revenue-data-quality-and-failures.md:112` | Proposed, decisions applied |

Phase applies to the platform dashboard only: phase 1 is the minimum for the Restaurants revenue page to show real numbers (#32, #36); phase 2 fills the remaining cards (#33, #34, #35).

## Not numbered

- `Restaurants/List` sorting (`sortBy` / `sortDir`) is ACCEPTED by the backend as additive parameters of D5 (no endpoint of its own), see [proposed/restaurants-list-sort.md](proposed/restaurants-list-sort.md). `Users/Search` has no sort parameters.
- The additive field `Revenue/Summary.failedAttempts` belongs to D1 (see `proposed/revenue-data-quality-and-failures.md`). `failedAttempts.retried` (final, 2026-12-02) = failed sessions in the period whose parent payment has `retry_count >= 2` (not distinct invoices).
