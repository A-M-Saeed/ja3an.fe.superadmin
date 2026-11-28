# Quickstart: validating the Super Admin Portal (all stories, on mocks)

**Feature**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md) | **Research**: [research.md](research.md)

How to run the portal locally on realistic mock data and prove each story works end to end. Contract details live in [contracts/](contracts/); entity shapes in [data-model.md](data-model.md). Scenario triggers below are the ones the mock services implement (research R12). The mocks reproduce the real contract exactly: the `Result<T>` envelope, the status table (empty-body 401, permission-denial 403 body, Result-body 409), offset-bearing instants, string enums and the `{items, pageNumber, pageSize, totalCount}` paging shape.

## Prerequisites

- Node `^22.12` or `^24`, `npm install` done.
- `src/environments/environment.ts` has `useMocks: true` (local default). `environment.dev.ts` and `environment.prod.ts` must stay `false`.
- Chrome with the Chrome DevTools MCP available for the UI checks (there is no Playwright e2e in this release; evidence comes from DevTools MCP).

## Run

```bash
npm start                  # ng serve, mocks on, opens http://localhost:4200
npm run build              # production build, must contain no mock code
npm run build:dev          # dev build, must contain no mock code
```

Reset the mock server state at any time by clearing every `sa.mock.*` key in the browser's local storage, or with `resetSuperAdminMockState()` in a spec.

## Mock scenarios

| Trigger (mock mode only)                                  | Behaviour                                                                                                                                                                                                                                                                                                                                            |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Login page "Sign in as SystemOwner (mock)"                | Signs in without credentials as a SystemOwner                                                                                                                                                                                                                                                                                                        |
| Login page "Sign in as customer (mock)"                   | The mock login succeeds and returns a non-platform role; the portal revokes the issued token, keeps no session and shows the staff-only message                                                                                                                                                                                                      |
| Restaurant search term `zzz`                              | No suggestions (empty state)                                                                                                                                                                                                                                                                                                                         |
| Period with no payments (Today on a fresh mock day)       | Zero figures and empty chart state                                                                                                                                                                                                                                                                                                                   |
| Revenue period with failed payment attempts               | `failedPaymentAttempts` greater than 0 (several attempts for one invoice each count)                                                                                                                                                                                                                                                                 |
| Currency filter on page 2                                 | EGP (default) lists the EGP restaurants; the seeded restaurant "Dollar Diner" (currency USD) appears only when USD is chosen, with amounts shown in USD and no conversion                                                                                                                                                                            |
| Restaurant named "Failing Grill"                          | Its details, branches, financials and sales calls fail (error state and Retry in each place; the six detail sections fail together with one Retry, Shifts and expenses fails on its own)                                                                                                                                                             |
| Restaurant named "Empty Kitchen"                          | No branches, devices or shifts (empty sections)                                                                                                                                                                                                                                                                                                      |
| `Users/PlanSummary`                                       | Takes about 6 seconds in the mock, and fails (500) while the local-storage flag `sa.mock.planSummaryFail` is set; the plan filter of `Users/Search` is equally slow                                                                                                                                                                                  |
| Seeded users                                              | A user with three roles (`RestaurantManager`, `RestaurantHR`, `BranchManager`), a blocked user (`isBlocked` true), users with `name`, `email` or `signUpDate` really `null`, and platform users with no restaurant                                                                                                                                   |
| Seeded device "Old KDS"                                   | Deactivated: `isActive` false, `deactivatedAt` set, no activation token involved                                                                                                                                                                                                                                                                     |
| Seeded branch with mixed working hours                    | One day 24 hours, one day closed, one overnight day (`from` later than `to`), the rest normal                                                                                                                                                                                                                                                        |
| Seeded branch with delivery zones                         | One main zone and one excluded area drawn on the map, view-only                                                                                                                                                                                                                                                                                      |
| Seeded restaurant with a lapsed subscription              | `currentPlan.isPaid` false; edit mode is still allowed under a valid grant                                                                                                                                                                                                                                                                           |
| Seeded request "held by someone else"                     | Switch to the second mock admin (see "Mock admin switch" below) to be the previous holder; as the first mock admin, Take over reports a stale holder once (`Grant.HolderChanged` with `value.holder`), then succeeds                                                                                                                                 |
| Seeded request about to expire (6.2 days old)             | Shows red; the "1 day left" notification exists in the inbox                                                                                                                                                                                                                                                                                         |
| Seeded expired request                                    | Shows the Expired label; Start and edit are rejected with `Grant.Expired`                                                                                                                                                                                                                                                                            |
| Branch location on a point outside Egypt                  | The browser rejects it before any request (same Egypt box as the backend, constants in data-model.md)                                                                                                                                                                                                                                                |
| Branch named "Outside Box Branch"                         | Its location save always returns `OutsideEgypt` from the mock, so the server-side rejection is visible inline even though the browser pre-check passes                                                                                                                                                                                               |
| Mock demo timer (local only)                              | Creates a "new support request" and its notification about 30 s after load                                                                                                                                                                                                                                                                           |
| Mock admin switch (mock mode only, header)                | Switches between 2 or 3 mock platform users, each with its own inbox; used for takeover, `Grant.NotHolder` and the previous-holder-only notification in one browser. Not present in dev or prod builds (covered by the no-mocks check)                                                                                                               |
| Failure flags (local storage, names set in tasks)         | `sa.mock.unauthenticated` (401 with empty body: session-expired path), `sa.mock.forbidden` (403 permission-denial body: signed out with the staff-only message), `sa.mock.dashboardFail` and `sa.mock.grantsFail` (500 or network error), `sa.mock.editFail` (edit calls fail), `sa.mock.planSummaryFail` (paid/free card and slow plan search fail) |
| `sa.mock.forceStale` flag                                 | Start, Take over and Done return `Grant.StaleVersion`; the page refetches the request and lets you decide again. A second Start from the other mock admin returns `Grant.AlreadyStarted` naming the holder instead                                                                                                                                   |
| Seeded inactive restaurant                                | Appears in the search and filters on pages 2 and 3 and in the users restaurant filter, labelled "inactive"                                                                                                                                                                                                                                           |
| Seeded USD restaurants ("Dollar Diner" and one more)      | Appear only when USD is chosen on page 2                                                                                                                                                                                                                                                                                                             |
| Seeded legacy-values restaurant                           | A short call-center number (`19999`), an `http://` social link and a short name: edit and save an unrelated field and the save succeeds; edit one of those fields to another bad value and only that field is rejected                                                                                                                               |
| Boundary demo seeds (1 to 2 minutes before each boundary) | Grants about to cross 1 day left, 3 days old and 7 days old; the console clock helper (name set in tasks, for example `saMock.advanceClock('2m')`) shifts the mock clock AND the portal's server clock, and the mock sweeper creates the "1 day left" notification exactly once                                                                      |

## Validation scenarios

### P1 Foundation

1. Open `/` while signed out: redirected to `/login`. Click the mock sign-in: land on Revenue; sidebar shows 5 pages with the current one highlighted.
2. Click "Sign in as customer (mock)": the "this portal is for platform staff only" message appears, no `sa_token` or `sa_refresh` exists afterwards, the mock records that the token was revoked, and no page is reachable. (Real mode: any valid non-platform account behaves the same, because the shared login accepts every account and the portal checks `roles` itself.)
3. Toggle language: texts and direction flip (RTL to LTR) at once and persist after reload; first visit is Arabic. In Arabic, every number and date still uses Latin digits (0-9) while month and day names are Arabic words.
4. Collapse the sidebar on desktop (icons only); narrow the window below 768 px: the sidebar becomes an overlay and closes after choosing a page.
5. Bell: unread badge shows the count ("99+" above 99); open the dropdown, mark one as read, mark all as read; wait for the demo timer: a new notification appears without refresh (the ping triggers a refetch); click a support notification (`superadmin:support-requests/{id}`): it opens page 5 on that request. Switch language: the notification text changes to the other language.
6. Session: delete `sa_token` and `sa_refresh` and trigger a call: the session-expired dialog sends you to sign in. Logout from the profile menu ends the session.
7. Run the Admin app on another port in the same browser: signing in or out of one does not affect the other (separate `sa_` keys and lock name).
8. Sign-in form: the submit button stays disabled until the reCAPTCHA challenge is completed (real mode; the mock hides the challenge); blocking the captcha script shows the captcha-failed message. Logout from the profile menu signs out at once with no confirmation question. Mock admin switch: switch user, and the bell shows that user's own notifications.
9. Calendar pickers (period filter, users sign-up range): month and day names are Arabic with Saturday first in Arabic, English in English, digits always Latin, and the wording changes when the language is toggled.

### P2 Platform revenue

1. Default period is Last 30 days. Figures show: total including VAT, total excluding VAT, VAT amount, paying restaurants, failed payment attempts. There is no refunds figure and no net income figure.
2. Check the sums on a known mock period: 1,140.00 including VAT shows 1,000.00 excluding VAT and a VAT amount of 140.00 (including = excluding + VAT amount). The word "profit" appears nowhere (both languages).
3. Failed payment attempts: pick the period with seeded failed attempts; the figure counts each failed try and never raises revenue.
4. Revenue over time shows two lines (including and excluding VAT); the second chart splits revenue by payment type: New subscription, Renewal, Plan change, Add-on. No product split (Ja3an / Ja3an Connect) appears anywhere.
5. Custom period: end before start or more than 366 days is rejected with a message and the previous period stays applied; exactly 366 days is accepted; a single day is accepted.
6. Empty period, loading and a failed card (stop the mock with a failing trigger) show their states with Retry; one card failing does not blank the others.

### P3 Restaurants sales

1. Currency filter is shown with EGP selected. Switch to USD: only "Dollar Diner" (and other USD restaurants) appear in search, the filter list, the charts and totals; amounts show USD; nothing is converted. Switch back to EGP: a selected USD restaurant is dropped from the selection.
2. Type one letter in the search: suggestions appear and refine per letter (Arabic and English, ignoring Arabic diacritics and letter variants) with no network request per keystroke (check the network panel: only the one Options call at page load, a repeat visit gets a 304 and uses the cache). A whitespace-only query shows no filter. The inactive restaurant is offered labelled "inactive". Pick one: it is checked in the filter list. Check another in the filter: it shows in the search box.
3. One restaurant with branches selected: the branch filter appears with multi-select; branch picks do not appear in the search box. Select two restaurants: the branch filter disappears and picks are cleared.
4. No selection: 4 restaurant lines plus one average line, and the average ignores zero-sales restaurants. One restaurant: its line only. Two to four: one line each, no average. Five or more: top 4 of the selection plus the average of the rest.
5. Both charts present (Sales, Net sales), totals match the current selection; "Today" (one day) switches both charts to 24 hourly points labelled `HH:mm`; no "profit" wording.

### P4 Users

1. Figures: customer accounts (labelled as per restaurant), restaurant owners, restaurant staff, platform users, new sign-ups in the period.
2. The paid and free card is separate: with the slow `PlanSummary` (about 6 seconds) it shows only its own skeleton while the other figures, the chart and the table load at once. With the failure flag set it shows an error with Retry in that card only. The plan filter of the table behaves the same (only the table shows its loading state).
3. Sign-ups chart follows the period. Table search and every filter (type, role, restaurant, paid or free, sign-up date range, active or blocked) combine; paging works; "clear all" resets. The restaurant filter lists active and inactive restaurants (inactive labelled); the sign-up range cannot end after today; the default page size is 20 (10 and 50 available).
4. The multi-role user shows all three roles; filtering by `RestaurantHR` finds that user. The blocked user shows Blocked. Users with a null name, email or sign-up date show "not available"; platform users show "not applicable" in the restaurant cell.
5. No individual customer is ever listed; no last-login or usage-time column exists.

### P5 Restaurants directory

1. Toggle cards and rows; reload: the choice is remembered. Search and paging work; each item shows logo (placeholder when missing), name, plan (product name Ja3an or Ja3an Connect plus paid or free), status and branch count.
2. Open a restaurant: sections Basics, Branches, Settings, Current plan, Menu counts, Devices, Shifts and expenses. Basics shows the call-center number, the six social links (Facebook, Instagram, X, YouTube, Snapchat, TikTok), one logo (no gallery), cuisine, price range and business type by their Arabic or English names (from the Lookups list; a code without a name shows raw), and the ordering settings (offers delivery, offers pickup, payment timing with hold minutes). Online payment, cash on delivery and under construction are in Settings, not in Basics. Default page size is 20 for cards and rows.
3. Branches: flags (online ordering disabled, pickup disabled, delivery disabled, busy); working hours for Saturday to Friday showing times, "24 hours" for the 24-hour day, "Closed" for the closed day and an overnight shift for the day whose closing time is earlier than its opening time; delivery fee (0 when off) and maximum distance in km; delivery zones on a map, view-only, with an empty state for a branch without zones.
4. Settings shows the currency, the fixed 14% tax rate read-only plus whether tax is on, and online payment, cash on delivery and under construction; no "tax included" option.
5. Devices show app type (POS or KDS), device type (Mobile or PC), model, OS, app version, last seen, active state, activated at, deactivated at; "Old KDS" shows inactive with its deactivated time.
6. Shifts and expenses: status (Open, Closed, Pending approval), opened by, opened at, closed at, opening, closing and expected cash, difference and its note, cash and non-cash sales, reviewer; there is no "closed by". Expenses show date, category, amount, notes. Change the period in this section: only it reloads.
7. Open "Empty Kitchen" and "Failing Grill": empty states per section; for "Failing Grill" the six detail sections (Basics, Branches, Settings, Current plan, Menu counts, Devices) fail together with ONE error and ONE Retry (they come from a single call), while Shifts and expenses is independent and can succeed or fail on its own. Open a restaurant id that does not exist: a "restaurant not found" state. Open a branch with no coordinates: the map shows an empty state with no marker.
8. Confirm that none of the forbidden data types appears (credentials, KYC, tokens, token hashes, IP and MAC addresses, network info, script content, raw payloads, PIN codes, customer personal data).

### P6 Support requests and edit grants

1. Page 5 shows "New requests" (created under 3 days ago, gray or yellow) and "All requests" (done, or older than 3 days) in the order red, expired, gray, yellow, green, with tabs and counts. Status is also written as a label.
2. Start a gray request: it turns yellow, shows you as the holder, and opens the restaurant in edit mode with the banner (number, restaurant, message, time remaining).
3. Edit and save each section; each saves immediately and appears in the changes list:
   - Basics (names, descriptions, call-center number, cuisine and price range chosen from the Lookups dropdowns, social links) and the logo (JPG or PNG up to 2 MB; a webp or a file over 2 MB is rejected with a clear message).
   - Ordering settings (turn delivery and pickup both off: the "menu only" confirmation is required; `PayFirst` with online payment off is blocked).
   - Settings (currency EGP, USD or SAR; tax on/off only, the 14% rate stays read-only; online payment, cash on delivery, under construction, all edited here).
   - Branch info (names, addresses, phones, the four flags).
   - Working-hours editor: seven rows Saturday to Friday with from/to and a 24-hours flag; set one day to 24 hours, one to closed (no hours) and one overnight; saving sends all seven days; an invalid row (only one time set, equal times, times on a 24-hour row) blocks the save.
   - Location: click the map (the marker moves and latitude/longitude fill in) or type the numbers (each updates the other); the branch addresses stay unchanged; a point outside Egypt is rejected in the browser; the "Outside Box Branch" shows the server-side `OutsideEgypt` message inline.
   - Delivery: fee on or off, fee amount, maximum distance entered in km.
   - Device rename and deactivate (the warning says sessions end at once and a new activation code is needed; the device then shows inactive).
4. Domain, business type, plan, menu counts, shifts and expenses, tax rate, branch city, governorate, country, main-branch and disabled state, and delivery zones are read-only: the zones are only drawn on a map, there is no add, edit or delete, and there is no add or delete branch.
5. Edit with a lapsed subscription: open the seeded lapsed restaurant under a started request; every editable section still saves.
6. Leave the page with a dirty form: the leave warning appears.
7. Press Done: "Did you finish all the changes requested in the message?"; Yes turns it green and moves it to the All table at once. Open it: the list of changes is shown (what, who, when; no before/after values).
8. Take over (one browser, no second profile): sign in as the first mock admin and open the seeded "held by someone else" yellow request; "Take over" shows "This request is being handled by X. Take it over?"; the first confirm reports the stale holder and refreshes the dialog, the second succeeds: you are the holder. Use the mock admin switch to become the previous holder: only that user's bell has the "request taken over" notification (the other mock admins have none), and their next save is rejected with `Grant.NotHolder` (a `Result` body, so they are NOT signed out), a message naming the new holder, and edit mode ends without a second leave-page prompt. Pressing Start on the same grey request as the second admin after the first admin started it returns `Grant.AlreadyStarted` naming the holder; set `sa.mock.forceStale` to see the `Grant.StaleVersion` refetch behaviour.
9. Let a request pass its expiry (use the seeded expired one, or shorten it with the mock helper): further changes are rejected with `Grant.Expired` and edit mode ends.
10. Boundaries (use the seeds 1 to 2 minutes before each boundary, or the console clock helper): when the clock crosses 1 day left the row turns red, the "1 day left" notification arrives once, and the tables and counts are refetched once; crossing 3 days moves the row between tables; crossing 7 days shows Expired. Check the network panel: one coalesced refetch per crossing, not one per row. The tables also reload on a notification ping, when the tab becomes visible again, on reconnect and after your own Start, Take over or Done.
11. Open a Green or Expired request with more than one page of changes: the changes list is paged and shows the newest first. Failure flags: `sa.mock.grantsFail` shows the tables' own error and Retry (no global toast); `sa.mock.editFail` keeps the form open with an error and Retry; `sa.mock.forbidden` signs you out with the staff-only message; `sa.mock.unauthenticated` ends the session with the session-expired message after the unsaved-work warning if you are mid-edit.
12. Switch language in the middle of editing a form: the typed text stays.

## Automated checks

```bash
npm run lint
npm test -- --runInBand --shard=1/3   # then 2/3 and 3/3 on Node 24
npm run format:check
npm run build
npm run build:dev                     # both builds run scripts/verify-no-mocks.mjs
```

After each story, record in the PR: the Chrome DevTools MCP console and network check, screenshots in Arabic (RTL) and English (LTR) at desktop and mobile widths, and the Lighthouse accessibility score for the new pages (research R17).
