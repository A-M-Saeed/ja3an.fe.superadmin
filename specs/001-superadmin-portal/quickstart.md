# Quickstart: validating the Super Admin Portal (all stories, on mocks)

**Feature**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md) | **Research**: [research.md](research.md)

How to run the portal locally on realistic mock data and prove each story works end to end. Contract details live in [contracts/](contracts/); entity shapes in [data-model.md](data-model.md). Scenario triggers below are the ones the mock services implement (research R12). The mocks reproduce the real contract exactly: the `Result<T>` envelope, the status table (empty-body 401, permission-denial 403 body, Result-body 409), offset-bearing instants, string enums and the `{items, pageNumber, pageSize, totalCount}` paging shape.

## Prerequisites

- Node `^22.12` or `^24`, `npm install` done.
- `src/environments/environment.ts` has `useMocks: true` (local default). `environment.dev.ts` and `environment.prod.ts` must stay `false`.
- Chrome with the Chrome DevTools MCP and Playwright MCP available for the UI checks.

## Run

```bash
npm start                  # ng serve, mocks on, opens http://localhost:4200
npm run build              # production build, must contain no mock code
npm run build:dev          # dev build, must contain no mock code
```

Reset the mock server state at any time by clearing every `sa.mock.*` key in the browser's local storage, or with `resetSuperAdminMockState()` in a spec.

## Mock scenarios

| Trigger (mock mode only)                            | Behaviour                                                                                                                                                                                                          |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Login page "Sign in as SystemOwner (mock)"          | Signs in without credentials as a SystemOwner                                                                                                                                                                      |
| Login page "Sign in as customer (mock)"             | The mock login succeeds and returns a non-platform role; the portal revokes the issued token, keeps no session and shows the staff-only message                                                                    |
| Restaurant search term `zzz`                        | No suggestions (empty state)                                                                                                                                                                                       |
| Period with no payments (Today on a fresh mock day) | Zero figures and empty chart state                                                                                                                                                                                 |
| Revenue period with failed payment attempts         | `failedPaymentAttempts` greater than 0 (several attempts for one invoice each count)                                                                                                                               |
| Currency filter on page 2                           | EGP (default) lists the EGP restaurants; the seeded restaurant "Dollar Diner" (currency USD) appears only when USD is chosen, with amounts shown in USD and no conversion                                          |
| Restaurant named "Failing Grill"                    | Its details, branches and financials calls fail (error state and Retry)                                                                                                                                            |
| Restaurant named "Empty Kitchen"                    | No branches, devices or shifts (empty sections)                                                                                                                                                                    |
| `Users/PlanSummary`                                 | Takes about 6 seconds in the mock, and fails (500) while the local-storage flag `sa.mock.planSummaryFail` is set; the plan filter of `Users/Search` is equally slow                                                |
| Seeded users                                        | A user with three roles (`RestaurantManager`, `RestaurantHR`, `BranchManager`), a blocked user (`isBlocked` true), users with `name`, `email` or `signUpDate` really `null`, and platform users with no restaurant |
| Seeded device "Old KDS"                             | Deactivated: `isActive` false, `deactivatedAt` set, no activation token involved                                                                                                                                   |
| Seeded branch with mixed working hours              | One day 24 hours, one day closed, one overnight day (`from` later than `to`), the rest normal                                                                                                                      |
| Seeded branch with delivery zones                   | One main zone and one excluded area drawn on the map, view-only                                                                                                                                                    |
| Seeded restaurant with a lapsed subscription        | `currentPlan.isPaid` false; edit mode is still allowed under a valid grant                                                                                                                                         |
| Seeded request "held by someone else"               | Take over reports a stale holder once (`Grant.HolderChanged` with `value.holder`), then succeeds                                                                                                                   |
| Seeded request about to expire (6.2 days old)       | Shows red; the "1 day left" notification exists in the inbox                                                                                                                                                       |
| Seeded expired request                              | Shows the Expired label; Start and edit are rejected with `Grant.Expired`                                                                                                                                          |
| Branch location with a point outside Egypt          | Save is rejected with `OutsideEgypt`, nothing saved                                                                                                                                                                |
| Mock demo timer (local only)                        | Creates a "new support request" and its notification about 30 s after load                                                                                                                                         |

## Validation scenarios

### P1 Foundation

1. Open `/` while signed out: redirected to `/login`. Click the mock sign-in: land on Revenue; sidebar shows 5 pages with the current one highlighted.
2. Click "Sign in as customer (mock)": the "this portal is for platform staff only" message appears, no `sa_token` or `sa_refresh` exists afterwards, the mock records that the token was revoked, and no page is reachable. (Real mode: any valid non-platform account behaves the same, because the shared login accepts every account and the portal checks `roles` itself.)
3. Toggle language: texts and direction flip (RTL to LTR) at once and persist after reload; first visit is Arabic. In Arabic, every number and date still uses Latin digits (0-9) while month and day names are Arabic words.
4. Collapse the sidebar on desktop (icons only); narrow the window below 768 px: the sidebar becomes an overlay and closes after choosing a page.
5. Bell: unread badge shows the count ("99+" above 99); open the dropdown, mark one as read, mark all as read; wait for the demo timer: a new notification appears without refresh (the ping triggers a refetch); click a support notification (`superadmin:support-requests/{id}`): it opens page 5 on that request. Switch language: the notification text changes to the other language.
6. Session: delete `sa_token` and `sa_refresh` and trigger a call: the session-expired dialog sends you to sign in. Logout from the profile menu ends the session.
7. Run the Admin app on another port in the same browser: signing in or out of one does not affect the other (separate `sa_` keys and lock name).

### P2 Platform revenue

1. Default period is Last 30 days. Figures show: total including VAT, total excluding VAT, VAT amount, paying restaurants, failed payment attempts. There is no refunds figure and no net income figure.
2. Check the sums on a known mock period: 1,140.00 including VAT shows 1,000.00 excluding VAT and a VAT amount of 140.00 (including = excluding + VAT amount). The word "profit" appears nowhere (both languages).
3. Failed payment attempts: pick the period with seeded failed attempts; the figure counts each failed try and never raises revenue.
4. Revenue over time shows two lines (including and excluding VAT); the second chart splits revenue by payment type: New subscription, Renewal, Plan change, Add-on. No product split (Ja3an / Ja3an Connect) appears anywhere.
5. Custom period: end before start or more than 366 days is rejected with a message and the previous period stays applied; exactly 366 days is accepted; a single day is accepted.
6. Empty period, loading and a failed card (stop the mock with a failing trigger) show their states with Retry; one card failing does not blank the others.

### P3 Restaurants sales

1. Currency filter is shown with EGP selected. Switch to USD: only "Dollar Diner" (and other USD restaurants) appear in search, the filter list, the charts and totals; amounts show USD; nothing is converted. Switch back to EGP: a selected USD restaurant is dropped from the selection.
2. Type one letter in the search: suggestions appear and refine per letter (Arabic and English). Pick one: it is checked in the filter list. Check another in the filter: it shows in the search box.
3. One restaurant with branches selected: the branch filter appears with multi-select; branch picks do not appear in the search box. Select two restaurants: the branch filter disappears and picks are cleared.
4. No selection: 4 restaurant lines plus one average line, and the average ignores zero-sales restaurants. One restaurant: its line only. Two to four: one line each, no average. Five or more: top 4 of the selection plus the average of the rest.
5. Both charts present (Sales, Net sales), totals match the current selection; "Today" (one day) switches both charts to 24 hourly points labelled `HH:mm`; no "profit" wording.

### P4 Users

1. Figures: customer accounts (labelled as per restaurant), restaurant owners, restaurant staff, platform users, new sign-ups in the period.
2. The paid and free card is separate: with the slow `PlanSummary` (about 6 seconds) it shows only its own skeleton while the other figures, the chart and the table load at once. With the failure flag set it shows an error with Retry in that card only. The plan filter of the table behaves the same (only the table shows its loading state).
3. Sign-ups chart follows the period. Table search and every filter (type, role, restaurant, paid or free, sign-up date range, active or blocked) combine; paging works; "clear all" resets.
4. The multi-role user shows all three roles; filtering by `RestaurantHR` finds that user. The blocked user shows Blocked. Users with a null name, email or sign-up date show "not available"; platform users show "not applicable" in the restaurant cell.
5. No individual customer is ever listed; no last-login or usage-time column exists.

### P5 Restaurants directory

1. Toggle cards and rows; reload: the choice is remembered. Search and paging work; each item shows logo (placeholder when missing), name, plan (product name Ja3an or Ja3an Connect plus paid or free), status and branch count.
2. Open a restaurant: sections Basics, Branches, Settings, Current plan, Menu counts, Devices, Shifts and expenses. Basics shows the call-center number, the six social links (Facebook, Instagram, X, YouTube, Snapchat, TikTok), one logo (no gallery) and the ordering settings (offers delivery, offers pickup, payment timing with hold minutes, online payment, cash on delivery, under construction).
3. Branches: flags (online ordering disabled, pickup disabled, delivery disabled, busy); working hours for Saturday to Friday showing times, "24 hours" for the 24-hour day, "Closed" for the closed day and an overnight shift for the day whose closing time is earlier than its opening time; delivery fee (0 when off) and maximum distance in km; delivery zones on a map, view-only, with an empty state for a branch without zones.
4. Settings shows the currency and the fixed 14% tax rate read-only plus whether tax is on; no "tax included" option.
5. Devices show app type (POS or KDS), device type (Mobile or PC), model, OS, app version, last seen, active state, activated at, deactivated at; "Old KDS" shows inactive with its deactivated time.
6. Shifts and expenses: status (Open, Closed, Pending approval), opened by, opened at, closed at, opening, closing and expected cash, difference and its note, cash and non-cash sales, reviewer; there is no "closed by". Expenses show date, category, amount, notes. Change the period in this section: only it reloads.
7. Open "Empty Kitchen" and "Failing Grill": empty and error states per section.
8. Confirm that none of the forbidden data types appears (credentials, KYC, tokens, token hashes, IP and MAC addresses, network info, script content, raw payloads, PIN codes, customer personal data).

### P6 Support requests and edit grants

1. Page 5 shows "New requests" (created under 3 days ago, gray or yellow) and "All requests" (done, or older than 3 days) in the order red, expired, gray, yellow, green, with tabs and counts. Status is also written as a label.
2. Start a gray request: it turns yellow, shows you as the holder, and opens the restaurant in edit mode with the banner (number, restaurant, message, time remaining).
3. Edit and save each section; each saves immediately and appears in the changes list:
   - Basics (names, descriptions, call-center number, cuisine, price range, social links) and the logo (JPG or PNG up to 2 MB; a webp or a file over 2 MB is rejected with a clear message).
   - Ordering settings (turn delivery and pickup both off: the "menu only" confirmation is required; `PayFirst` with online payment off is blocked).
   - Settings (currency EGP, USD or SAR; tax on/off only, the 14% rate stays read-only; online payment, cash on delivery, under construction).
   - Branch info (names, addresses, phones, the four flags).
   - Working-hours editor: seven rows Saturday to Friday with from/to and a 24-hours flag; set one day to 24 hours, one to closed (no hours) and one overnight; saving sends all seven days; an invalid row (only one time set, equal times, times on a 24-hour row) blocks the save.
   - Location: pick a point on the map; the branch addresses stay unchanged; a point outside Egypt is rejected.
   - Delivery: fee on or off, fee amount, maximum distance entered in km.
   - Device rename and deactivate (the warning says sessions end at once and a new activation code is needed; the device then shows inactive).
4. Domain, business type, plan, menu counts, shifts and expenses, tax rate, branch city, governorate, country, main-branch and disabled state, and delivery zones are read-only: the zones are only drawn on a map, there is no add, edit or delete, and there is no add or delete branch.
5. Edit with a lapsed subscription: open the seeded lapsed restaurant under a started request; every editable section still saves.
6. Leave the page with a dirty form: the leave warning appears.
7. Press Done: "Did you finish all the changes requested in the message?"; Yes turns it green and moves it to the All table at once. Open it: the list of changes is shown (what, who, when; no before/after values).
8. Take over: open the seeded "held by someone else" yellow request; "Take over" shows "This request is being handled by X. Take it over?"; the first confirm reports the stale holder and refreshes the dialog, the second succeeds: you are the holder and the previous holder receives a notification (and nobody else). Open the app in a second browser profile as the previous holder: their next save is rejected with `Grant.NotHolder`, a message naming the new holder, and edit mode ends.
9. Let a request pass its expiry (use the seeded expired one, or shorten it with the mock helper): further changes are rejected with `Grant.Expired` and edit mode ends.
10. Boundaries: wait for or simulate the clock crossing 1 day left (turns red, one notification), 3 days (moves between tables), 7 days (Expired) without a page refresh.

## Automated checks

```bash
npm run lint
npm test -- --runInBand --shard=1/3   # then 2/3 and 3/3 on Node 24
npm run format:check
npm run build
npm run build:dev                     # both builds run scripts/verify-no-mocks.mjs
```

After each story, record in the PR: the Chrome DevTools MCP console and network check, screenshots in Arabic (RTL) and English (LTR) at desktop and mobile widths, and the Lighthouse accessibility score for the new pages (research R17).
