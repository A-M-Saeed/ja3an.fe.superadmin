# Field-by-field check of the two super-admin contracts against `origin/main` (read-only)

> Note: this file records the earlier draft contracts (12 dashboard + 21 grant endpoints). The current contracts have 13 dashboard + 17 grant = 30 endpoints. Update: endpoint 9 `RestaurantsSales` is RETIRED (29 of the original 30 are live); see contracts/ENDPOINTS.md.

`origin/main` is `f1f39c7b` after `git fetch`. Nothing was modified. I didn't read the two contract files myself; three agents did. I re-checked one of their key findings (the cancelled-order GUID) and it holds.

**Bottom line**

- All 12 dashboard endpoints and all 21 grant and edit endpoints are new. The Grants module has no entity, table, controller or notification category on `origin/main`.
- Much of what the contract treats as simple fields is not stored in the database: product per payment, plan names and limits, paid/free, subscription refunds, cash vs non-cash sales, expense date, working-hours shape.
- Several contract rules contradict the real backend: day numbering, tax editing, image gallery, plan limits, read-only branch fields, error envelope, and idempotency.

Abbreviations: `CB/` = `Ja3an_CoreBussiness/`; Domain entities are in `CB/Ja3an_CoreBussiness.Domain/DomainDefinition/`; seeders in `…Infrastructure/DataSeeding/`; Postgres functions in `…Infrastructure/Database/Postgres/Functions/`. Verdicts: OK, RENAME, DERIVED, MISSING, WRONG.

## 1. Answers to the 15 specific checks

1. **Restaurant basics**
   - Ordering settings are columns on `restaurants` (`Restaurant.cs`):
     - `offers_delivery`, `offers_pickup` (bool, default true).
     - `payment_timing` (`PayLater=0` means orders go to the kitchen before payment; `PayFirst=1` means held until paid).
     - `pay_first_hold_minutes` (int, default 30, validated 5 to 240 in `Application/Restaurant/OrderingSettings/OrderingSettings.cs`).
   - Online payment and cash-on-delivery are `user_settings` keys `EnableOnlinePayment` and `EnableCahsOnDelivery`, not restaurant columns.
   - Social links are six string columns: `facebook`, `instagram`, `twitter` (this is X), `youtube`, `snapchat`, `tiktok`. There is no WhatsApp or Website column and no URL validation. They are written by a separate endpoint, `PUT Restaurant/UpdateMyRestaurantSocialMedia`, gated by the read permission `GetMyRestaurantData`.
   - Cuisine: `cuisine_type_id` is a foreign key to `cuisines` (`code`, `name`, `name_ar`; 21 seeded, for example EGYPTIAN, LEBANESE). The backend writes by Guid, not by code.
   - Price range: `price_range_id` points to a lookup whose codes are `$`, `$$`, `$$$`, `$$$$` (Cheap, Moderate, Expensive, Luxury). There is no integer 1 to 4.
   - Business type: `business_type_id` points to a lookup with codes Restaurant, CloudKitchen, Individual, Cafe. **No update endpoint exists**; it is set only at restaurant creation.
   - Images: `logo` and `image` (single) hold MinIO keys.
     - Read URLs are presigned and valid for 1 hour (`IFileService.GetFileUrlAsync`, `Application/Services/FileService/FileService.cs`).
     - The permanent public address is `{PaymentSettings:ApiBaseUrl}/api/public/restaurants/{id}/logo`, an anonymous redirect (`Application/Restaurant/RestaurantLogoLinks.cs`).
     - There is no `cdn.ja3an.com` in the code.
2. **Settings**
   - `user_settings` has `user_id` (nullable), `restaurant_id` and `key`. By convention there is one row per (restaurant, key). Reads and updates ignore `user_id`, and no unique index was found, so duplicates are possible.
   - **Currency** is a free string (default "EGP"); no ISO validation on write. (Superseded 2026-12-02: nullable, no default EGP.)
   - **EnableTax** accepts only "true" or "false".
   - **TaxPercentage** is forced to "14" on every write (`Application/Services/Helper/RestaurantOrderTax.cs:17-20`); any other value is ignored, not rejected.
   - Tax is always inside the price. The 14% is extracted from prices that already include it. There is no "tax included" toggle.
3. **Branches**
   - Info fields and phones are on `restaurants_branches` (`RestaurantBranche.cs`).
   - Location: `latitude` and `longitude` (`double?`). The `Area` geometry column is never written by the location handlers.
   - **Working hours:** `branch_work_schedule` has one row per (branch, day).
     - Columns: `day_id` (lookup GUID), `from` and `to` (`TimeSpan?`), `is_24_hours`.
     - The day ids (`DaysListDetailSeeder.cs`, `a569e9a8-683e-455e-9b9d-00000000000N`) are N=1 for SAT, 2 SUN, 3 MON, 4 TUE, 5 WED, 6 THU, 7 FRI. **There is no 0=Sunday in the API.** The Postgres heatmap uses 0=Sunday and a stored procedure uses 1=Sunday, but neither is the API id.
     - A closed day is a missing row, or a row without from/to. Overnight means from > to.
   - Delivery fields:
     - `enable_delivery_amount_service` (bool).
     - `delivery_service_amount` (`double`, not null, default 0).
     - `maximum_delivery_distance` (`double`, not null, default 20000). The unit is not documented in code; the default suggests metres.
   - **Delivery zones:**
     - `Area` is a Polygon (SRID 4326).
     - Validation (`Application/DeliveryZone/DeliveryZonePolygonBuilder.cs`): at least 3 points, closed ring, valid geometry, inside Egypt. Errors are `DeliveryZone.*`.
     - Only one non-excluded (main) area per branch (`DeliveryZone.MainArea.AlreadyExists`).
     - `main_zone_id` is documented as "the main area a hole belongs to", but `CreateDeliveryZoneCommandHandler` always sets it to null.
   - **Read-only fields:** nothing is structurally read-only. Country, governorate and city are writable in `UpdateBranchGeneralInfo`. `is_main` is writable via `SetAsMainBranch`. `is_disabled` is writable via `UpdateBranchOperationSettings`.
4. **Devices**
   - `app_type` is `Pos=1` or `Kds=2` (`DeviceAppType.cs`). `device_type_id` is Mobile or PC (`DeviceTypeSeeder.cs`). There is no Tablet, Printer or Other.
   - Deactivation (`DeviceController.DeactivateDevice`) does not flip `is_active`:
     - It ends all sessions, clears `device_token_hash` and sets `deactivated_at` and `deactivated_by_user_id`.
     - After commit it publishes MQTT `deviceDeactivated/{restaurantId}/{deviceId}` and deactivates the push registration.
     - It is idempotent: an already-deactivated device returns 200 with 0 sessions ended.
     - There is no reactivation endpoint; the device needs a new activation code.
   - The "active" state is derived from `device_token_hash`, not from `is_active`.
5. **Plans and limits**
   - The only numeric limit is **branch count**, from the Kill Bill catalog `limits` element (`Application/Services/KillBillServices/PlanPresentation/KillBillCatalogReader.cs:150-175`, `Pricing/Ja3anPlanRules.cs`). It applies to branch creation only.
   - Features are the `PlanFeature` enum (OrdersPanel, PosSelling, Kds, PosRefunds, TableZones, RestaurantTax, MobileApp and others).
   - No `maxDevices`, `maxImages`, `maxMenuItems`, `maxMenuCategories`, `maxUsers` or `maxDeliveryZonesPerBranch` exists anywhere.
   - `RestaurantController`, `RestaurantBrancheController`, `DeviceController` and `UserSettingController` carry no `[RequireSubscription]` or `[RequireFeature]`. So **none of the contract's editable actions can ever hit a plan limit or a plan feature gate today** (basics, branch info/hours/location/delivery, delivery zones, settings, device rename/deactivate, logo). Only branch creation and deletion are quota-gated, and those are out of scope.
6. **Shifts and expenses**
   - `shifts` (`Shift.cs`):
     - Cash fields: `opening_cash`, `closing_cash?`, `expected_cash?` (frozen at close), `difference?` (counted minus expected; negative is a shortage), `difference_note`.
     - People and times: `user_id` (the opener), `open_datetime` and `close_datetime?`, and `reviewed_by_user_id`, `reviewed_at` and `review_note`. `branch_id` is non-null.
     - `status` is Open=1, Close=2, PendingApproval=3.
     - There is no closer column; closing only writes `ModifiedBy`.
   - Cash vs non-cash sales are **not stored**. They are computed in `Application/Services/ShiftCashService/ShiftCashService.cs:30-90`.
   - `expenses` (`Expenses.cs`): `restaurant_id`, `branch_id?`, `expenses_category_id?`, `shift_id?`, `amount`, `notes`, `image`. **No date column**; the date is `created_date`. `expenses_category` has `name` and `name_ar` but no code.
7. **Revenue**
   - `subscription_payments` identifies only a payment type (`payment_type`: NewSubscription=1, Renewal=2, PlanChange=3, Addon=4). **The product (Ja3an vs Connect) is not stored.**
   - Connect branch add-ons are `Addon` payments whose plan prefix is `connect-branch-`; the add-on kind and plan are in `subscription_addon_purchases`, joined on `killbill_invoice_id`.
   - VAT basis:
     - `amount` is gross, including 14% VAT.
     - `subtotal` is `Round(amount/1.14)`.
     - `tax_amount` is `amount − subtotal`.
     - `tax_rate` is 0.14. All are stored per row (`Application/Services/KillBillServices/Pricing/SubscriptionPricingService.cs:113-123`).
   - **Subscription refunds to restaurants are not stored.** `SubscriptionPaymentStatus.Refunded` is read but never written. The Kill Bill event handler has no refund case, and invoice adjustments and immediate cancellations write `WrittenOff`. The order-refund tables (`refund`, `refund_item`) are restaurants' own money, not platform money.
8. **Sales**
   - **Correct "cancelled" GUID:** `8f5a0f3e-9c51-4bf2-9827-00000000001f` (`Domain/Constants/OrderStatusIds.cs:12`). Completed is `…00000000001e`.
   - `3ce22c9a-…-000000000002` is an **order-item** status, not an order status. I confirmed that four of the older box functions compare `orders.status_id` against it, so they never match and cancelled orders count as sales:
     - `get_total_sales_box`
     - `get_total_count_canceled_orders_box`
     - `get_total_online_card_orders_box`
     - `get_total_cash_collection_orders_box`
   - The unified `ja3an_dashboard_*` functions use the correct GUID. This corrects my earlier statement that the two GUIDs were two candidates for "cancelled".
   - **What counts as sales today:** `ja3an_dashboard_scope_orders` and `ja3an_dashboard_summary` count every non-cancelled order. That includes Pending, Approved, Accepted, Preparing, Ready and OutForDelivery, and excludes test orders, deleted or inactive rows and abandoned online checkouts. The contract says "completed", which is a different definition.
   - Flag: `orders.is_test_order` (`Order.cs:229`).
   - Refund date: `refund.processed_date`, falling back to `created_date`. Amount: `refund_item.amount`. Expense date: only `created_date`.
   - **Single currency: no.** Each restaurant has a `Currency` setting (EGP, USD or SAR possible), and there is no exchange-rate table. Subscription payments default to EGP. (Superseded 2026-12-02, backend decision: the restaurant `Currency` is nullable and the backend invents no default; a restaurant without one has `currency: null` and is excluded from every currency-specific dashboard. Any 'no setting counts as EGP' reading is obsolete.)
9. **Users**
   - Every user is one row in `user` with `created_date` (nullable, default now), `is_blocked` (`bool?`, nullable), `is_active` and `is_deleted`.
   - Role codes are `roles.name` (`Domain/Constants/RoleIds.cs`, `RolesSeeder.cs`):

   | Role                                                      | Assignable?  |
   | --------------------------------------------------------- | ------------ |
   | SystemOwner, SystemAdmin, SystemSupport                   | no           |
   | Customer                                                  | no           |
   | RestaurantOwner                                           | no           |
   | RestaurantManager                                         | yes          |
   | RestaurantHR                                              | yes          |
   | RestaurantCashier                                         | yes          |
   | RestaurantWaiter                                          | yes          |
   | BranchManager                                             | yes          |
   | BranchFloorSupervisor                                     | yes          |
   | RestaurantOperation, RestaurantAccounting, RestaurantChef | no (removed) |
   - A user can hold several roles.

10. **Login and reCAPTCHA**
    - **Route:** `POST api/User/Login` (`Controllers/UserController.cs:47`, anonymous, form body).
    - **Captcha is not enforced.**
      - `SystemLoginQuarryHandler.cs:84` calls `verifyToken`, but the `if (!isCaptchaValid)` block directly below it is commented out.
      - The score check is also commented out in `Application/Services/GoogleCaptchaService/GoogleCaptchaService.cs`. It posts to `siteverify`, so v2 or v3 both pass, and the only config key is `GoogleReCaptcha:SecretKey`.
      - A missing or placeholder token reaches Google, fails, and is ignored.
      - But if Google can't be reached, `verifyToken` throws and login fails with `LoginFailed`.
    - **No platform-role check:** any enabled, verified user gets 200 and a token, including restaurant owners. The only role gate is for `RestaurantEmployee` (only RestaurantManager and RestaurantHR). The frontend must check roles, or the backend needs a new check.
    - **Login errors:** all HTTP 401, message is an i18n key: `LoginFailed`, `AccountDisabled`, `EmailNotVerified`, `UserNotActive`, `DashboardNotAllowed`.
    - **Login response (`value`):** `accessToken`, `refreshToken`, `expiresIn`, `refreshExpiresIn`, `userId`, `restautantDomain` (misspelled on the wire), `restaurantId`, `branchId`, business-type fields, `name`, `email`, `imageUrl`, `roles` (code names), `permissions` (names), `managedBranchIds`.
    - There is no self-profile endpoint. The options are the login payload, or a new `GET api/SuperAdmin/Me`.
11. **Notifications**
    - **Categories** are seeded with EF `HasData` in `NotificationCategorySeeder.cs`, so every change needs a migration. There are nine, with fixed ids in `NotificationCategoryIds.cs`: promotion, announcement, orders_sales, financial, branches, menu, staff_shifts, security_system, digest. None is support-related. A new category needs a constant, a seeder row with the System bit, and a migration.
    - **Titles and bodies** are stored as literal pairs (`Title`, `TitleAr`, `Body`, `BodyAr`), not templates. At read time `Application/Notifications/NotificationInbox.cs` picks one per `Accept-Language` (any `en*` gives English, everything else Arabic) and falls back to the other if empty.
    - **`action_link`** (max 500 characters) is validated at publish by `Application/Services/Notifications/NotificationTargets.cs`. Allowed for staff audiences: `admin:{path}` and the `pos:` targets. **`superadmin:` would be refused** unless the validator is extended. **Decided link: `superadmin:support-requests/{id}`** (the `admin:support-requests/{id}` alternative is not used).
    - **Platform users:** the five endpoints (`GetMy`, `GetMyLatest`, `GetMyUnreadCount`, `MarkAsRead/{id}`, `MarkAllAsRead`) key on the bearer's user id, with no restaurant or subscription requirement. Do not send `X-Branch-Id`. The empty-GUID tenant exists only in the MQTT topic.
12. **Error envelope**
    - What exists is `Result<T>`, not `ResponseModel<T>`. Its keys are `value`, `isSuccess`, `isFailure`, `error` (`{code,message}`; never null; empty object on success), `validationErrors` and `hasValidationErrors`.
    - Status codes today:

    | Status        | What the API returns                                                                                                                |
    | ------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
    | 400           | Result body (field errors use the property name as `code`) or `ValidationProblemDetails`; all unmapped domain codes also become 400 |
    | 401           | Result body, or an **empty body** when there is no token                                                                            |
    | 403           | Result body, `{error:"Forbidden",permission,message,timestamp}` on permission denial, or the plan-upgrade body                      |
    | 404           | Result body only where a controller returns it explicitly                                                                           |
    | 409           | **ProblemDetails**, only for a fixed list of codes (`Order.*`, `Print.*`, `Offer.FeaturedConflict`)                                 |
    | 422, 413, 415 | **never produced** (only framework limits)                                                                                          |
    | 500           | ProblemDetails; `detail` carries the exception message, which leaks internals                                                       |
    - Sources: `Abstractions/ApiController.cs` (`HandleFailure`), `Middlewares/GlobalExceptionHandler.cs`, `Infrastructure/Authorization/PermissionAuthorizationResultHandler.cs`.

13. **Audit**
    - There is no before/after extension point. `AuditLogger` stores the command's own properties as `details_json` (secrets redacted, cut at 8,000 characters, which can leave invalid JSON).
    - It writes in a separate scope after the handler commits, so the audit row is not in the change's transaction.
    - **Risk:** `RestaurantId` is filled from the branch, so a super-admin command carrying a `BranchId` lands in the restaurant owner's audit viewer.
    - There is no grant column. `entity_id` takes the command's `Id` or the first non-context `*Id` Guid.
    - **Smallest additive change:**
      1. A new scoped `IAuditChangeScope` with `Set(name, before, after)`.
      2. `AuditLogger` merges it into `details_json`.
      3. New super-admin handlers insert their own audit row before commit.
      4. A column or separate store for the grant number and for values larger than 8,000 characters.
      5. Leave `restaurant_id` null for platform-only rows.
14. **Idempotency-Key** (the super-admin API has none; the restaurant-side `CreateSupport` accepts an OPTIONAL `Idempotency-Key` header, absent = current behaviour, and returns `number`; backend decision 2026-12-02)
    - A table exists, but no filter or attribute. `IdempotencyRecord` has a unique `Key` (Guid) and a `Response` string, and `LockAsync` takes an advisory lock inside an open transaction.
    - Header handling is per controller (`WebOrderController`, `PosOrdersController`). The pattern to copy is `Application/PosOrders/PosOrderIdempotency.cs`.
    - Not implemented: a 24-hour retention (no expiry column and no cleanup), route or user scoping, and a 422 `KeyReused` (a mismatch becomes 400).
    - The key must be a UUID; the contract's "8 to 64 characters" is wrong.
15. **Assumption tables:** see section 5.

**Conventions the contract must match**

- JSON is camelCase.
- Enums serialize as integers unless `[JsonConverter(JsonStringEnumConverter)]` is applied.
- `DateTimeOffset` serializes as ISO-8601 with an offset (a UTC value may print as `+00:00`, not `Z`; I did not verify this at runtime).
- Notification timestamps are Cairo offsets.
- Paging: `PagedResultResponce` is `{currentPage, totalPages, pageSize, totalCount, items}`; notifications use `{items, pageNumber, pageSize, totalCount}`. `PagingRequest` defaults to 10 per page and silently clamps to 100.

## 2. Dashboards contract (`superadmin-dashboards-api.md`): per endpoint

**Contract-wide**

- Only `SuperAdminController` exists, at `api/[controller]`. All nested routes are new.
- `AccessSuperAdminPortal` is MISSING. Use `PlatformAdministration` (policy `PermissionPlatformAdministration`), already given to all three platform roles (`Epic2PermissionMatrixSeeder.cs:99-101`), or add a new permission.
- ETag/304 and `Cache-Control: no-store` are new work.
- The error codes `Validation.*`, `Dashboard.*`, `Users.InvalidUserType`, `Restaurants.NotFound`, `Auth.*` and `Server.Error` do not exist.

**GET Revenue/Summary** (source `subscription_payments`)

| Field              | Verdict     | Real source                                                                                           |
| ------------------ | ----------- | ----------------------------------------------------------------------------------------------------- |
| currency           | DERIVED     | `currency` (default "EGP")                                                                            |
| totalInclVat       | OK          | `SUM(amount)` where status Paid (2) and `paid_at` in Cairo range                                      |
| totalExclVat       | OK          | `SUM(subtotal)`, which equals `Round(gross/1.14)` per row                                             |
| vatAmount          | DERIVED     | `SUM(tax_amount)`                                                                                     |
| refunds, netIncome | **MISSING** | no stored subscription refund                                                                         |
| payingRestaurants  | DERIVED     | `COUNT(DISTINCT restaurant_id)`                                                                       |
| failedPayments     | WRONG       | the ledger has one row per invoice; attempts are in `subscription_payment_sessions` (status Failed=4) |

Zero-amount "free start" rows also have status Paid (`SubscriptionPaymentLedger.cs:93`); harmless for sums.

**GET Revenue/Series**

| Field                         | Verdict     | Note                                                                                 |
| ----------------------------- | ----------- | ------------------------------------------------------------------------------------ |
| granularity, points[].date    | DERIVED     | Cairo bucket of `paid_at`                                                            |
| points[].inclVat / exclVat    | DERIVED     | as Summary                                                                           |
| byProduct.ja3an, ja3anConnect | **MISSING** | product is only in Kill Bill                                                         |
| byProduct.addOns              | WRONG       | `payment_type=Addon` also includes Connect branch add-ons; upgrades are `PlanChange` |
| productTotals                 | DERIVED     | sum of the above                                                                     |

**GET Restaurants/Search and Options**

| Field                | Verdict | Note                            |
| -------------------- | ------- | ------------------------------- |
| id                   | OK      | `restaurants.id`                |
| nameAr               | OK      | `name_ar` (nullable)            |
| nameEn               | RENAME  | `name` (nullable)               |
| branchCount          | DERIVED | count of `restaurants_branches` |
| Arabic normalisation | MISSING | no shared helper found          |
| ≤ 200 rows           | UNKNOWN | no cap in code                  |

**GET Restaurants/List**

| Field                                     | Verdict               | Note                                                                                                                                     |
| ----------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| id, nameAr, nameEn, isActive, branchCount | OK / RENAME / DERIVED | `restaurants.is_active` (from `BaseDomain`)                                                                                              |
| logoUrl                                   | DERIVED               | presigned 1-hour URL or the public logo redirect                                                                                         |
| planNameAr / planNameEn                   | **WRONG**             | the plan is not in the database; only product names exist ("Ja3an" / "جعان", "Ja3an Connect" / "جعان كونكت", `Ja3anProducts.cs:107,113`) |
| totalCount, pageNumber, pageSize          | DERIVED               |                                                                                                                                          |

The existing `SuperAdmin/GetAllRestaurants` returns only name, nameAr, createdDate and fullName.

**GET Restaurants/{id}/Branches**: OK (`id`, `name_ar`, `name`). A `Restaurants.NotFound` 404 is new.

**GET Restaurants/{id}/Details**

| Field                                            | Verdict           | Note                                                                                    |
| ------------------------------------------------ | ----------------- | --------------------------------------------------------------------------------------- |
| id, isActive, nameAr, nameEn, descriptionAr/En   | OK / RENAME       | `description` and `description_ar`                                                      |
| logoUrl                                          | DERIVED           |                                                                                         |
| images[]                                         | **MISSING**       | only one `image` column; no gallery                                                     |
| socialLinks[]                                    | WRONG shape       | six columns; no WhatsApp or Website                                                     |
| domain, subdomain                                | RENAME            | `full_domain`, `sub_domain`                                                             |
| cuisine, businessType                            | RENAME            | return `cuisines.code` and the lookup code                                              |
| priceRange (1 to 4)                              | WRONG             | lookup codes `$` to `$$$$`; map by count of `$`                                         |
| orderingSettings.deliveryEnabled / pickupEnabled | RENAME            | `offers_delivery`, `offers_pickup`                                                      |
| orderingSettings.dineInEnabled                   | **MISSING**       | dine-in is never controlled                                                             |
| orderingSettings.isAcceptingOrders               | **MISSING**       | closest is the inverted `RestaurantUnderConstruction` setting plus branch flags         |
| orderingSettings.allowScheduledOrders            | **MISSING**       |                                                                                         |
| orderingSettings.preparationTimeMinutes          | DERIVED           | `OrderEstimationTime` (string)                                                          |
| branches[]: id, names, addresses, phones         | OK / RENAME       |                                                                                         |
| branches[]: city/governorate/country names       | DERIVED           | lookups                                                                                 |
| branches[]: isMain, isDisabled                   | RENAME            | `is_main`, `is_disabled`                                                                |
| branches[]: location                             | DERIVED           | `latitude`, `longitude`                                                                 |
| branches[]: workingHours `{from,to,days}`        | WRONG shape       | one row per day with a GUID day id and `is_24_hours`                                    |
| branches[]: delivery.deliveryServiceAmount       | WRONG             | not nullable; send 0                                                                    |
| branches[]: delivery.maximumDeliveryDistance     | WRONG             | not nullable; default 20000; unit unclear (not km)                                      |
| branches[]: deliveryZones[]                      | WRONG semantics   | one main area per branch; excluded areas are separate rows; `mainZoneId` is always null |
| settings.currency                                | DERIVED           | `Currency` setting                                                                      |
| settings.taxRatePercent                          | WRONG             | fixed at 14                                                                             |
| settings.taxIncluded                             | **MISSING**       | always inside the price; use `EnableTax`                                                |
| currentPlan.*                                    | DERIVED / MISSING | Kill Bill only; names are product names; no plan limits in code                         |
| menuCounts                                       | DERIVED           | counts of `items` and `categories`; filters not verified                                |
| devices[]: id, name, lastSeenAt                  | OK                | `last_seen_at`                                                                          |
| devices[]: isActive                              | WRONG             | derive from `device_token_hash`                                                         |
| devices[]: type                                  | WRONG             | `app_type` Pos/Kds or device type Mobile/PC                                             |
| activeGrantId                                    | MISSING           | no grant entity                                                                         |

Never serialise `device_mac_address`, `device_ip_address`, `network_info` or `device_token_hash`.

**GET Restaurants/{id}/Financials**

| Field                                | Verdict                 | Note                                                                                                                                                                                              |
| ------------------------------------ | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| shifts[]: id, branchId, branch names | OK / RENAME             |                                                                                                                                                                                                   |
| openedAt / closedAt                  | RENAME                  | `open_datetime`, `close_datetime`                                                                                                                                                                 |
| openedByName                         | DERIVED                 | `shifts.user_id` to `user.full_name`                                                                                                                                                              |
| closedByName                         | **MISSING**             | no closer column                                                                                                                                                                                  |
| openingCash, closingCash             | OK                      |                                                                                                                                                                                                   |
| cashSales, nonCashSales, totalSales  | **MISSING** (derivable) | not stored; computed in `ShiftCashService.cs:51-66`                                                                                                                                               |
| cashDifference                       | WRONG                   | stored `difference` = counted − expected, where expected = opening + cash sales + cash in − cash out − expenses − cash refunds; the contract formula leaves out cash in/out, expenses and refunds |
| expenses[]: id, amount               | OK                      |                                                                                                                                                                                                   |
| expenses[]: date                     | WRONG                   | no date column; use `created_date` in Cairo                                                                                                                                                       |
| expenses[]: category                 | RENAME                  | `expenses_category.name` (nullable FK)                                                                                                                                                            |
| expenses[]: note                     | RENAME                  | `notes`                                                                                                                                                                                           |
| totals, isTruncated                  | DERIVED / NEW           |                                                                                                                                                                                                   |
| currency                             | DERIVED                 | the restaurant's `Currency` setting                                                                                                                                                               |

**POST Dashboard/RestaurantsSales** (RETIRED: endpoint 9 is not built; replaced by `GET Dashboard/*` #32 to #36. Historical verification notes follow.)

| Field                                         | Verdict     | Note                                                                                                     |
| --------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------- |
| restaurantIds, branchIds, from, to            | OK          | validate that branches belong to the restaurant                                                          |
| currency                                      | WRONG       | restaurants have different currencies; no FX source                                                      |
| labels                                        | DERIVED     | Cairo days                                                                                               |
| series[].restaurantId, names                  | OK / RENAME |                                                                                                          |
| salesPoints                                   | WRONG       | the existing series counts non-cancelled orders, not completed; it returns hourly buckets when from = to |
| netSalesPoints                                | **MISSING** | no per-day refund or expense query                                                                       |
| totalSales, totalNetSales, averageOf, average | DERIVED     | needs a new function                                                                                     |

All `ja3an_dashboard_*` functions are single-restaurant: `ja3an_dashboard_scope_orders`, `_summary` (period totals only), `_series`, `_branches` and others. Top 4 plus average of the rest needs a new platform-wide function grouped by (restaurant, Cairo day) over orders, refunds and expenses. It also needs a sort-stable tie-break and a rule for restaurants with zero sales.

**GET Users/Summary**

| Field                                     | Verdict     | Note                                                                                                             |
| ----------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------- |
| counts.customers                          | DERIVED     | `RestaurantUser` rows (per restaurant, not distinct people); the type is also used elsewhere, so it is ambiguous |
| counts.restaurantOwners                   | DERIVED     | `RestaurantOwner` type or role                                                                                   |
| counts.restaurantStaff                    | DERIVED     | `RestaurantEmployee`                                                                                             |
| counts.platformUsers                      | DERIVED     | `Admin` type, or a null type with a platform assignment (`MqttAuthService.IsPlatformUserAsync`, line 348)        |
| newSignUps                                | DERIVED     | `user.created_date` in Cairo range                                                                               |
| paidRestaurantUsers / freeRestaurantUsers | **MISSING** | Kill Bill per restaurant account                                                                                 |

**GET Users/SignUps**: DERIVED from `created_date` (nullable) by bucket.

**GET Users/Search**

| Field                  | Verdict     | Note                                                                             |
| ---------------------- | ----------- | -------------------------------------------------------------------------------- |
| id                     | OK          |                                                                                  |
| name                   | RENAME      | `full_name` (nullable)                                                           |
| email                  | OK          | nullable                                                                         |
| role                   | WRONG       | multi-valued; example "Manager" does not exist (the code is `RestaurantManager`) |
| restaurantId and names | DERIVED     | `user.restaurant_id` or the assignment                                           |
| signUpDate             | WRONG       | nullable                                                                         |
| isActive               | WRONG       | use `is_blocked == true` (nullable `bool?`)                                      |
| plan filter            | **MISSING** | Kill Bill                                                                        |

Never return phone, mobile, `national_id` or `pin_code`.

## 3. Grants contract (`superadmin-grants-api.md`): per endpoint

**Grants 1 to 7 (New, All, {id}, Start, TakeOver, Complete, Changes)**

- All are MISSING; the module does not exist on `origin/main`.
- Needed:
  - A grant table: id, number sequence, `restaurant_id`, message (2000), status (New, InProgress, Done), `holder_id`, `version`, timestamps, `expiring_notified_at`.
  - Update 2026-11-30: no unique index is needed. Several open grants per restaurant are allowed; grants are created by the existing `POST api/ContactUs/CreateSupport` (`Message` + `ComplainType`) and a `complain_type` column is added (closed enum).
- Derivable once the table exists:

| Field                               | Verdict | Note                                         |
| ----------------------------------- | ------- | -------------------------------------------- |
| restaurantId, restaurantNameAr / En | OK      | `restaurants.id`, `name_ar`, `name`          |
| expiresAt                           | DERIVED | created + 168 h                              |
| isUrgent, tab membership, tabCounts | DERIVED |                                              |
| serverNow                           | DERIVED | `TimeProvider`                               |
| permissions block                   | DERIVED | from status, expiry and holder               |
| holder `{id,name}`                  | MISSING | foreign key to `user`; name from `full_name` |
| number, message, status, version    | MISSING |                                              |

- Compare-and-set for Start, TakeOver and Complete: the pattern exists (`xmin` in the refund claim, AGENTS.md 017). It is not built for grants.
- Changes (endpoint 7): no table. The audit log cannot carry it as specified (see check 13).

**Edits 8 to 21: common problems**

- Preconditions 1 to 4 (grant exists, not expired, InProgress, holder) are MISSING.
- **The existing edit handlers cannot be reused unchanged.** They take the restaurant from the caller (`_currentUser.GetRestaurantIdAsync()`), and `IBranchAccess.EnsureAccessAsync` (`Application/Services/Authorization/BranchAccess.cs:127-161`) refuses a branch whose restaurant is not the caller's own. A platform user with no restaurant gets `BRANCH_ACCESS_DENIED`. This is the reason the earlier recommendation was shared services taking an explicit restaurant id.
- Precondition 7 ("plan limits") cannot happen today (check 5).

| #      | Endpoint                        | Existing backend                                                    | Corrections                                                                                                                                                                                                                                                                                                                                                      |
| ------ | ------------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 8      | PUT Restaurant/Basics           | `POST Restaurant/UpdateRestaurantMainInfo` (form, `EditRestaurant`) | No name rules in the validator, and the handler assigns null if a name is absent (`UpdateRestaurantMainInfoCommandHandler.cs:54-55`). Description limits are missing. Social links are a separate endpoint and permission. Business type has no write path. Cuisine and price range need code-to-id resolution. `callCenterNumber` is missing from the contract. |
| 8      | orderingSettings                | `PUT Restaurant/OrderingSettings` (`EditRestaurant`)                | The real fields are `offers_delivery`, `offers_pickup`, `payment_timing` and `pay_first_hold_minutes`. Turning both channels off needs `confirmMenuOnly`, and pay-first needs online payment. The other contract fields are missing.                                                                                                                             |
| 9      | POST Restaurant/Logo            | same MainInfo command                                               | **webp is not allowed**; only jpeg, jpg and png (`UpdateRestaurantMainInfoCommandValidator.cs:14-22`). Max 2 MB matches. There is no 4096-pixel check and no byte-content check. Errors are `Error.Restaurant.Logo.*` (400), not 413/415. The URL is presigned, not a CDN URL. `logo_crop_metadata` is missing from the contract.                                |
| 10, 11 | Restaurant/Images (add, delete) | none                                                                | **MISSING.** `restaurants.image` is a single column; banners are a different feature. `maxImages` does not exist. Drop these or build a gallery.                                                                                                                                                                                                                 |
| 12     | PUT Restaurant/Settings         | `PUT UserSetting/UpdateUserSetting` (`UpdateUserSetting`)           | Currency has no ISO check. `taxRatePercent` is not editable (forced to 14). `taxIncluded` does not exist. The real toggle `EnableTax` is missing from the contract.                                                                                                                                                                                              |
| 13     | PUT Branches/{id}/Info          | `POST UpdateBranchGeneralInfo` (form, `EditBranch`)                 | No validator, so the contract's length and phone rules are missing. Country, governorate and city are writable, so they are not read-only. `is_busy` and `image` are also writable.                                                                                                                                                                              |
| 14     | PUT Branches/{id}/WorkingHours  | `POST UpdateBranchWorkingHours` (form, `EditBranch`)                | Wrong shape: the backend takes `WorkingHours[{BranchId, Is24Hours, DayId, From, To}]`, one entry per day with GUID day ids. No validator exists. The write deletes days that are absent from the payload, so a partial payload removes days.                                                                                                                     |
| 15     | PUT Branches/{id}/Location      | `POST UpdateBranchLocation` (body, `EditBranch`)                    | The command also overwrites `Address` and `AddressAr` (null if not sent). A point must be inside Egypt's bounding box (`OutsideEgypt`).                                                                                                                                                                                                                          |
| 16     | PUT Branches/{id}/Delivery      | `PUT UpdateBranchDeliverySettings` (`ManageBranchSettings`)         | The amount and distance are not nullable. The validator requires amount ≥ 0 (> 0 when the service is enabled) and distance > 0. There is no max or decimal rule.                                                                                                                                                                                                 |
| 17     | POST …/DeliveryZones            | `POST AddDeliveryZone` (`ManageBranchSettings`)                     | One main area per branch. Errors are `DeliveryZone.Coordinates.Invalid`, `Polygon.Invalid`, `Polygon.OutsideEgypt`, `MainArea.AlreadyExists`, not `Validation.InvalidPolygon`. There is no 100-vertex cap and no zone-count limit. The response is only `{Id, Message}`.                                                                                         |
| 18     | PUT …/DeliveryZones/{zoneId}    | `PUT UpdateDeliveryZone`                                            | `UpdateDeliveryZoneCommand` has no `IsExcluded`, so it cannot be changed. Zone-to-branch checks use the caller's own scope.                                                                                                                                                                                                                                      |
| 19     | DELETE …/DeliveryZones/{zoneId} | `DELETE DeleteDeliveryZone/{id}`                                    | The response is a message only. The not-found code is `DeliveryZone.NotFound`. Whether the delete is soft was not verified.                                                                                                                                                                                                                                      |
| 20     | PUT Devices/{id}/Name           | `POST UpdateDevice` (`UpdateDevice`)                                | There is no rename-only command: `DeviceTypeId` is required. No validator. No branch-access check in the handler (a grant-scoped check is needed). Response is a message only; `type` and `isActive` follow the check 4 corrections.                                                                                                                             |
| 21     | POST Devices/{id}/Deactivate    | `POST DeactivateDevice`                                             | OK and idempotent. Also ends sessions, publishes MQTT and deactivates push; the contract should say so. Don't log a change for a no-op. Not-found code is `Device.NotFound`.                                                                                                                                                                                     |

**Notifications used by grants:** the five `api/Notifications/*` endpoints are OK (add the `api/` prefix). Categories `support_request_new`, `support_grant_expiring` and `support_request_taken_over` are MISSING; the `superadmin:` action link would be refused. A 5-minute expiry sweeper is feasible with the hosted-service pattern (`Middlewares/HostedServicesConfiguration.cs`); the `expiring_notified_at` compare-and-set is not built.

## 4. Real data missing from the contract (no secrets)

- **Restaurant:**
  - `call_center_number`
  - `payment_timing`, `pay_first_hold_minutes`
  - `EnableOnlinePayment`, `EnableCahsOnDelivery`
  - `RestaurantUnderConstruction` (stops web orders; relevant to opening-hours requests)
  - `Auto_Approve`, `EnableDiningPercentageService`, `DiningServicePercentage`, `DeliveryEstimationTime`, `Language`, `Pickup`
  - Sign-in texts (EN and AR, with length limits)
  - Brand theme, `login_image`, `image`
  - Read-only: `slug`, `app_id`
- **Branch:**
  - `is_busy`
  - `is_online_ordering_disabled`, `is_pickup_disabled`, `is_delivery_disabled`
  - `image`
  - Branch managers (`UpdateBranchManagers`)
- **Device:**
  - `device_model`, `manufacturer`, `device_os`, `device_os_version`, `platform`, `app_version`, `is_physical_device`
  - `station_id`, `app_type`
  - `activated_at` / `activated_by_user_id` and `deactivated_at` / `deactivated_by_user_id`
  - `is_preview`, `preview_expires_at`
  - `last_seen_at`
- **Shifts:**
  - Status, including the PendingApproval queue
  - `expected_cash`
  - `difference` and `difference_note`
  - Reviewer and review note
  - Derived: cash in/out, refunds
- **Expenses:**
  - Receipt `image`
  - Branch and shift link
- **Orders:**
  - Status set and `completed_at`
  - `is_test_order`
  - Payment status ids
- **Platform revenue:**
  - `subscription_addon_purchases` (kind, plan_name)
  - `subscription_cancellations`
  - `subscription_payment_sessions` (attempt history)

## 5. Assumption tables

| Assumption                                                                             | Verdict                                                                         |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Dashboards 1: ledger has amount incl. VAT, outcome, restaurant and product             | **Wrong** on product; no refund outcome                                         |
| 2: flat 14%, net = Round(gross/1.14)                                                   | **Confirmed**                                                                   |
| 3: refunds stored with a VAT basis                                                     | **Wrong** (no subscription refunds)                                             |
| 4: one platform currency                                                               | **Wrong** (per-restaurant currency, no FX)                                      |
| 5: test flag, cancelled status, refund and expense dates                               | **Partly wrong**: expense has no business date; no per-day refund/expense query |
| 6: ≤ 200 restaurants                                                                   | **Unknown**                                                                     |
| 7: role codes fixed                                                                    | **Confirmed** with correction (`RestaurantManager`, multi-role)                 |
| 8: `created_date` and `is_blocked` for all users                                       | **Partly wrong** (both nullable)                                                |
| 9: shift cash split, expense category code and date                                    | **Partly wrong**                                                                |
| 10: cuisine and business type catalogues; price range ints                             | **Confirmed** with correction (price range is `$` codes)                        |
| 11: day ids 0 = Sunday                                                                 | **Wrong** (GUIDs, SAT..FRI)                                                     |
| 11a: zones are polygons, fee and distance on the branch                                | **Confirmed** with corrections (one main area; fields not nullable)             |
| 12: CDN logo URL                                                                       | **Wrong** (presigned or API redirect)                                           |
| Grants 1: empty-GUID platform inbox                                                    | **Confirmed** (MQTT ping only)                                                  |
| 2: categories seeded; ar/en resolved at read time                                      | Categories **wrong**, none seeded; read-time pick confirmed                     |
| 3: scheduler ≤ 5 min                                                                   | **Confirmed**                                                                   |
| 4: one open grant, unique constraint (dropped 2026-11-30: several open grants allowed) | **Wrong** (nothing exists)                                                      |
| 5: day ids 0..6                                                                        | **Wrong**                                                                       |
| 6: hours as `{from,to,days}` rows                                                      | **Wrong** shape (replace-by-day is real)                                        |
| 7: zones and branch fields                                                             | **Partly confirmed**                                                            |
| 8: branch info fields read-only                                                        | **Wrong** on the read-only part                                                 |
| 9: `maxDeliveryZonesPerBranch`, `maxImages` exist                                      | **Wrong**                                                                       |
| 10: audit accepts grant number and actor, no values                                    | **Partly**: no grant column, and the default payload stores the full command    |
| 11: about 30 grants a month                                                            | **Unknown** (business)                                                          |
| 12: owner message plain text, 2,000 characters                                         | **Missing** (no field)                                                          |
| 13: grant row with version and compare-and-set                                         | **Missing** (pattern exists)                                                    |
| 14: Notifications endpoints accept platform users                                      | **Confirmed** by code reading (user-keyed, no tenant needed); not run live      |
| 15: MQTT ping, no grants topic                                                         | **Confirmed**                                                                   |

## 6. Consolidated contract corrections

**Global**

1. Replace `ResponseModel<T>` with the real `Result<T>` shape (`value`, `isSuccess`, `isFailure`, `error` `{code,message}`, `validationErrors`). Or specify a new envelope and build it.
2. Error codes: all `Validation.*`, `Auth.*`, `Server.Error`, `Idempotency.KeyReused`, `Grant.*`, `Dashboard.*`, `Users.*` and `Restaurants.NotFound` are new. Field errors use the property name as `code`.
3. 404, 409 and 422 are not generic today (409 is ProblemDetails for listed codes only; everything unmapped is 400). 413 and 415 are never produced. Either extend `HandleFailure` or change the contract to 400.
4. 401 with no token is an empty body; 403 on permission denial is `{error,permission,message,timestamp}`.
5. Replace `AccessSuperAdminPortal` with `PlatformAdministration`, or add the new permission to the seeder and the policy.
6. Idempotency: the key is a UUID, no 24-hour retention exists, and the mismatch status is 400 unless built.
7. Specify per-field date formats: `Z` is not guaranteed, and notification timestamps are Cairo offsets. Enums need explicit string converters.

**Auth** 8. State that captcha is not enforced and that a Google outage breaks login. 9. The "not a platform user" check does not exist. The frontend checks `roles` or `PlatformAdministration`, or add a backend check (which affects owner login). 10. Login payload: `restautantDomain` is misspelled; `roles` are code names. No self-profile endpoint exists.

**Dashboards** 11. **Revenue:** drop `refunds` and `netIncome`, or define a new subscription refund source (none exists). Product split is not derivable; add a product column or a Kill Bill lookup. `failedPayments` should count `subscription_payment_sessions`. 12. **Sales (endpoint 9 `RestaurantsSales`, RETIRED, historical):** state "completed" or "not cancelled". Today's functions count not cancelled. Use `…1f` for cancelled and fix the four older functions that use the item GUID. 13. **Restaurants list and details:** - Plan names are product names. - `limits.*`, `isPaid` and the paid/free counts come from Kill Bill, not the database. - Price range, cuisine and business type are codes. - Social links are six columns. - There is no `images[]`, `dineInEnabled`, `isAcceptingOrders` or `allowScheduledOrders`. - The delivery fields are not nullable and the distance unit is unclear. - Zones: one main area; excluded areas are separate rows. - Working hours are per-day rows with GUID day ids. 14. **Financials:** - Cash and non-cash sales and `closedByName` are derived or missing. - `cashDifference` uses a different formula than the stored `difference`. - Expense date is `created_date` in Cairo; category is a name. 15. **Users:** - `role` is multi-valued. - `isActive` becomes `is_blocked`. - Sign-up date is nullable. - Customers are counted per restaurant, not as distinct people. 16. **RestaurantsSales:** restaurant currencies differ with no FX source; either restrict to one currency or define a conversion. Net sales needs per-day refund and expense queries.

**Grants and edits** 17. Add the grant table, the number sequence, the `complain_type` column and the creation through the existing `ContactUs/CreateSupport` (no unique open-grant index). 18. Edit shapes: - Working hours become per-day rows with day GUIDs or codes (SAT..FRI), plus `Is24Hours`. - Basics use the corrected field mapping above. - Logo is jpeg or png only. - Settings: `taxRatePercent` is not editable, `taxIncluded` does not exist, and `EnableTax` is the real toggle. - Branch info: country, governorate, city, `is_busy` and image are writable; `is_main` and `is_disabled` have their own endpoints. - Location: the command overwrites addresses. - Zones: `isExcluded` is not updatable and error codes differ. - Device rename needs `DeviceTypeId`. 19. Drop `maxDeliveryZonesPerBranch`, `maxImages` and the images endpoints unless the owner wants new plan limits or a gallery. 20. Audit: add a grant column or entry type; write value-free or controlled entries (the default serializer stores the whole command); keep platform rows out of the owner's audit viewer. 21. Notifications: seed three `support_*` categories with a migration; extend `NotificationTargets` for the decided link `superadmin:support-requests/{id}` (the `admin:support-requests/{id}` alternative is not used). `priority` is `Critical`, `ActionNeeded` or `Digest`; `color` is hex; titles and bodies are one localised string. 22. Read source for details: use `GET Restaurant/Admin/GetRestaurantById/{id}` or build the new details endpoint.

## 7. Backend work bigger than the contract suggests

1. **A grant-scoped service layer** for 14 edit commands. The existing handlers resolve tenant and branch access from the caller, so each owner command needs its core extracted to take an explicit restaurant id, or a parallel set must be built. Plus a "target belongs to the grant's restaurant" check on every endpoint.
2. **Cross-restaurant sales function** (top 4 plus average of the rest, with net sales per day from refunds and expenses), with its own index or a daily rollup. Older single-restaurant functions are neither sargable nor correct.
3. **Platform revenue by product** needs a stored product or a Kill Bill lookup per payment, and a subscription refund model with a VAT basis (Kill Bill refund events are not handled today).
4. **Paid/free counts and plan names per restaurant** need Kill Bill calls, or a local mirror of the subscription state.
5. **Notification categories, a link target, an event, a 5-minute expiry sweeper** with a compare-and-set marker, and an audited path for the sweeper.
6. **Audit extension** (`IAuditChangeScope`, a grant column, a larger store, a platform-only viewer).
7. **Idempotency, compare-and-set (`version`) and retention** built per endpoint, with an `ExpiresAt` column and cleanup.
8. **Error envelope and status mapping** (404, 409, 422, 413, 415) in a new super-admin base controller or an extended `HandleFailure`, plus string enum converters.
9. **Login:** enforce or remove the commented-out captcha, add a platform-role check, and add a self-profile endpoint.
10. **Fix existing bugs the dashboards expose:** the four box functions using the item GUID; non-sargable `ja3an_dashboard_orders`; mixed completed vs not-cancelled definitions.
11. **New settings the contract assumes:** dine-in, accepting-orders and scheduled-orders flags, social links (WhatsApp, Website), a business-type write path, a gallery, and plan limits. Each needs schema and enforcement, so drop them or schedule them.
12. **Tests:** every new endpoint must be added to `EndpointAuthorizationCoverageTests`; any changed Postgres function needs the `.vN` revision plus a migration (`FunctionRevisionTests`).

## 8. Open questions

1. Is "sales" completed orders only, or every non-cancelled order as today? Does platform revenue need gross, net of VAT, or both, and do add-on and upgrade payments count as one product bucket?
2. Is a single platform currency required (convert or exclude non-EGP), and what is the FX source?
3. What does "refund" mean for subscriptions, and should a refund model be built now (with Kill Bill refund events)?
4. Where does the product (Ja3an vs Connect) come from: a new ledger column filled from Kill Bill, or a live lookup?
5. Which of the unbacked fields stay: dine-in, accepting-orders, scheduled-orders, social links for WhatsApp and Website, business-type editing, image gallery, plan limits?
6. What unit is `maximum_delivery_distance` (metres?), and should it be validated?
7. Should the grant path reuse the owner commands (through an extracted shared core) or have separate super-admin commands, and should a super admin be able to edit what an owner can only edit with a subscription?
8. Audit: does constitution §8 require before/after values in the database, and who may read them (not restaurant owners)? Is a new column acceptable?
9. Login: should the backend reject non-platform users on the portal login (affects the shared `User/Login`), and should captcha be enforced?
10. Which error envelope does the frontend mock use: the real `Result<T>` or a new one that this backend must implement?
11. Not verified by the agents: `GetRestaurantSettings` and `GetAllRestaurantSettings` authorization (the `[Authorize]` lines are commented out; earlier I reported them as anonymous), whether delivery-zone deletion is soft, and the live JSON form of dates (`Z` vs `+00:00`).

**Update 2026-12-02 (backend decisions).** One paging error for every paged list: 400 `SuperAdmin.Paging.Invalid`. Reset password for PlatformUser targets is refused for now (403 `SuperAdmin.Users.ResetNotAllowed`, Result body) until the Keycloak realm for platform users is confirmed. `Restaurants/List` `sortBy`/`sortDir` (additive) and the 6-line cap of `series.byRestaurant` are accepted. `ManagePlatformUsers` stays held by SystemOwner, SystemAdmin and SystemSupport; product confirms or narrows before production. `CreateSupport` (restaurant side) accepts an optional `Idempotency-Key` and returns `number`. Data-quality Items of `duplicateInvoiceRows` list the surplus rows only.
