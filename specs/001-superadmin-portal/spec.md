# Feature Specification: Ja3an Super Admin Portal

**Feature Branch**: `feature/superadmin-portal`

**Created**: 2026-11-28

**Status**: Draft

**Input**: User description: "Ja3an Super Admin Portal (`ja3an.fe.superadmin`): one specification covering the whole portal, organized as 6 prioritized, independently testable user stories (P1 to P6) so implementation can proceed one story at a time."

## Overview

A web portal for Ja3an platform staff (roles: SystemOwner, SystemAdmin, SystemSupport), referred to as "super admins". All three roles have the same full access to every page (one platform-level permission). Restaurant users and customers must never get in.

- **Languages**: Arabic (right-to-left) is the default; English (left-to-right) is fully supported. Every piece of text exists in both languages. Digits are always Latin (0-9) in both languages, exactly like the restaurant admin app (ja3an.fe.admin); only words, month names and day names change language.
- **Layout**: a sidebar listing the 5 pages, and a header with a language toggle, a notification bell, and a profile menu with logout.
- **Pages**: (1) Platform revenue, (2) Restaurants revenue (`/restaurants-revenue`, formerly Restaurants sales, see User Story 3 (retired)), (3) Users, (4) Restaurants directory, (5) Support requests.
- **Time zone**: all dates, periods, "today", "this month" and time-remaining values use Africa/Cairo time.
- **Data availability**: sign-in, session refresh and the notifications inbox are existing, real capabilities. Data for pages 1–5 and the support-request lifecycle do not exist on the server yet, so the portal MUST work end to end against realistic sample data, and that sample data MUST be switchable off later, without any visible UI change, once the real data is available.

### Shared Period Filter

Used on pages 1, 2, 3 and on the shifts section of a restaurant's details (page 4). It offers preset buttons **Today**, **Last 7 days**, **Last 30 days**, **This month**, and **Custom**. Custom opens a calendar to pick a start date and an end date. The maximum custom range is 366 days; the end date cannot be before the start date. The default preset is Last 30 days (see Assumptions). Preset definitions, all in Africa/Cairo and inclusive of today: **Today** = today only; **Last 7 days** = from today minus 6 days to today (7 calendar days); **Last 30 days** = from today minus 29 days to today (30 calendar days); **This month** = from the 1st of the current month to today.

## Clarifications

### Session 2026-11-28

- Decision (from the product owner): a Yellow (in-progress) support request can be taken over by any other platform user through a "Take over" action. A confirmation dialog names the current holder ("This request is being handled by X. Take it over?"). On confirm, the request is reassigned to the new user, only the new holder can continue editing, and the takeover (from whom, to whom, when) is recorded in the audit log under the request number. This replaces the earlier assumption that a stuck request ends only by Done or expiry.
- Q: When a request is taken over, should the previous holder be told right away? → A: Yes. Only the previous holder gets a "request taken over" bell notification (not all platform users); clicking it opens the request on page 5.

### Session 2026-11-28 - Analysis remediation decisions

- Restaurant search and the restaurant filter on pages 2 and 3 work on one list of all restaurants (active and inactive) that the portal loads once; matching happens in the browser, so no separate search request exists. Inactive restaurants are labelled "inactive". Page 2 narrows that list to the restaurants of the selected currency (search and filter list alike); the users filter on page 3 lists all of them.
- Support-request tables are server-authoritative: membership, order and tab counts come from the server; the portal asks for a fresh copy when a request crosses a time boundary, when a notification arrives, when the browser tab becomes visible again, when the live connection reconnects, and after the user's own actions.
- Cuisine, price range and business type options come from a lookup list provided by the platform, in Arabic and English; Basics editing uses it.
- Online payment, cash on delivery and "under construction" are shown and edited in the Settings section; Basics holds only the basics and the ordering settings.
- Basics validation applies only to fields the user changed, so a restaurant with older values (short hotline, non-https link, short name) can be saved without touching them.
- No end-to-end browser test suite is part of this release; evidence per story comes from manual browser checks.

### Session 2026-11-28 - Backend verification decisions

- Decision 9 (branch location editing): in edit mode the user sets a branch's location by clicking the map (marker moves, latitude/longitude fill in) or by typing the numeric fields, each updating the other; a point outside Egypt is rejected in the browser (bounding-box courtesy check, server `OutsideEgypt` authoritative); delivery zones stay view-only.
- Decision 1 (page 1 revenue): net income and subscription refunds are removed for this release (the backend does not store subscription refunds). Figures are revenue incl. VAT, revenue excl. VAT, VAT amount, paying restaurants and failed payment attempts. The revenue split is by payment type (New subscription, Renewal, Plan change, Add-on), not by product; the product split is a later enhancement.
- Decision 2 (page 2 sales; RETIRED 2026-12-02, replaced by the platform dashboards, see contracts/proposed/dashboard-platform.md): "sales" means every non-cancelled order (same as the restaurant dashboard), excluding test orders. A currency filter is added (default EGP); only restaurants in the selected currency are included, with no conversion. A restaurant with no currency (`currency: null`, no default EGP) is included in no currency, EGP included.
- Decision 3 (page 4 details): dine-in, accepting-orders and scheduled-orders flags, social links other than the six real networks, the image gallery and plan limits are removed. Added: call-center number, ordering settings, online payment and cash-on-delivery settings, "under construction", and branch flags. Social links are Facebook, Instagram, X, YouTube, Snapchat, TikTok. Tax shows the fixed 14% rate read-only with only an on/off toggle. Logo only (JPG/PNG, max 2 MB). Plan name is the product name plus paid/free. Devices, shifts and expenses show the real fields (no "closed by").
- Decision 4 (page 5 edit mode): delivery zones are view-only on a map (no add, edit or delete); every plan-limit rejection is removed; a super admin may edit even when the restaurant's subscription has lapsed; branch editable fields follow the real backend; working hours are per-day rows with a 24-hours flag.
- Decision 5 (page 3 users): a user can have several roles, all shown; active/blocked comes from the blocked flag; customers are counted as customer accounts per restaurant; the paid/free figures load in their own card, independently of the rest of the page.
- Decision 6 (formatting): Latin digits in both languages, exactly like ja3an.fe.admin; Arabic words, month names and day names.
- Decision 7 (audit): the audit log records no before/after values (product decision). This is a deviation from constitution section 8, recorded for the team lead to decide.
- Decision 8 (login): any account can sign in through the shared platform login; the portal then checks the roles and, for a non-platform user, cancels the sign-in (revokes the issued credentials), keeps no session and shows the "platform staff only" message. reCAPTCHA is handled exactly like ja3an.fe.admin (the backend does not enforce it); noted as a risk for the team lead.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Foundation: sign-in, shell, notifications, language (Priority: P1)

A platform staff member signs in with username and password (protected by reCAPTCHA), lands in the portal shell, navigates between the 5 pages, switches language, and receives notifications about support requests in real time.

**Why this priority**: Nothing else can be used or demonstrated without secure access, the navigation shell, and bilingual support. It also delivers the notification channel that P6 depends on.

**Independent Test**: Sign in as a platform user, a restaurant user, and a customer; navigate the sidebar; toggle language; trigger sample notifications and interact with the bell. Fully testable with empty placeholder pages for 1–5.

**Acceptance Scenarios**:

1. **Given** a user holding a platform role, **When** they submit valid credentials and pass reCAPTCHA, **Then** they are signed in and land on page 1.
2. **Given** a user with valid credentials but no platform role (restaurant user or customer), **When** they sign in, **Then** the sign-in is cancelled immediately (the credentials the backend issued are revoked), no session is kept, no page is reachable, and they see a clear message "this portal is for platform staff only". With sample data this is demonstrable with a restaurant-owner account (and a customer account) offered next to the platform account on the sign-in screen.
3. **Given** the sign-in form, **When** the reCAPTCHA challenge has not been completed, **Then** the submit button is disabled; **When** the challenge script cannot load, **Then** a clear captcha-failed message is shown; **Given** invalid credentials or a failed reCAPTCHA, **When** they submit, **Then** a clear error is shown and no session is created.
4. **Given** a signed-in user whose session is about to expire, **When** the session can be renewed, **Then** it renews silently without interrupting what they are doing.
5. **Given** a session that cannot be renewed, **When** the user next acts, **Then** they see a session-expired message and are returned to the sign-in page; if they have unsaved work in edit mode, they are warned about it (with a way to copy their typed text) before being sent to sign-in.
6. **Given** a signed-in user, **When** they choose Logout in the profile menu, **Then** the session ends immediately (no confirmation question) and they return to sign-in; protected pages are no longer reachable.
7. **Given** an unauthenticated visitor, **When** they open any page address directly, **Then** they are sent to sign-in and, after a successful sign-in, to the page they asked for.
   7a. **Given** the saved return address after sign-in is not an internal path of the portal (it does not start with a single `/`, starts with `//`, contains a scheme such as `https:` or `javascript:`, contains a backslash, or does not name a known page), **When** sign-in succeeds, **Then** the user lands on page 1 (`/revenue`) instead and is never sent to an external address.
8. **Given** the sidebar on desktop, **When** the user collapses it, **Then** it shows icons only; **When** on a mobile-width screen, **Then** it appears as an overlay that opens from the header and closes after choosing a page.
9. **Given** any page, **Then** the sidebar highlights the current page.
10. **Given** the language toggle, **When** switched, **Then** all text, the layout direction (RTL/LTR), and date wording (month and day names, including those in the calendar pickers, whose first day of the week is Saturday in Arabic, and those on the chart axes) change at once while digits stay Latin, and the choice is remembered on the next visit. First-time visitors see Arabic.
11. **Given** unread notifications, **Then** the bell shows an unread badge with the exact count up to 99 and "99+" above that; the badge is hidden at zero.
12. **Given** the bell is opened, **Then** a dropdown lists the latest notifications (newest first) with type, text, and time; the user can mark one as read, or mark all as read, and the badge updates immediately.
13. **Given** the portal is open, **When** a new notification is created elsewhere, **Then** it appears in the bell without a page refresh.
14. **Given** a "new support request", "support grant expires in 1 day" or "request taken over" notification, **When** the user clicks it, **Then** it is marked read and page 5 opens showing that related request. Notification text is shown in the current language.
15. **Given** the portal and the restaurant admin app (ja3an.fe.admin) are both used on the same machine and browser, **When** a user signs in or out of one, **Then** the other's session and settings are unaffected.

---

### User Story 2 - Platform revenue dashboard (Priority: P2)

A super admin opens page 1 to see Ja3an's own income for a chosen period: how much came from restaurant subscriptions and add-ons, how much of it is VAT, and how many payment attempts failed.

**Why this priority**: It is the highest-value business view and has the simplest data shape; it also establishes the shared period filter and chart conventions reused by P3 and P4.

**Independent Test**: Open page 1 with sample data, change periods, and check every figure and chart against known sample values.

**Acceptance Scenarios**:

1. **Given** page 1, **Then** the shared period filter is shown with the default preset selected, and all figures and charts reflect that period.
2. **Given** a period, **Then** the page shows: total revenue including VAT; revenue excluding VAT; the VAT amount; number of paying restaurants; number of failed payment attempts. Amounts refunded to restaurants and net income are NOT shown in this release.
3. **Given** a single payment of 1,140.00 including VAT, **Then** revenue excluding VAT is 1,000.00 (VAT is 14%, is not Ja3an's money, and is removed from the figure).
4. **Given** a single payment of 1,140.00 including VAT (1,000.00 excluding VAT), **Then** the VAT amount shown is 140.00.
   4a. **Given** several payments, **Then** revenue excluding VAT is the sum of each payment's own excluding-VAT amount and the VAT amount is the sum of each payment's own VAT, both rounded per payment when the payment was recorded, not a rounding of the total: three payments of 10.00 including VAT each have 8.77 excluding VAT and 1.23 VAT, so the page shows 30.00 including VAT, 26.31 excluding VAT and 3.69 VAT (not 26.32).
5. **Given** payments with mixed outcomes, **Then** only successful payments count toward revenue; the failed-payments figure counts failed payment attempts (each failed try, even several for the same invoice) and never adds to revenue.
6. **Given** the revenue-over-time chart, **Then** it shows two lines (including VAT, excluding VAT) across the selected period.
7. **Given** the revenue-by-payment-type chart, **Then** it breaks revenue down by New subscription, Renewal, Plan change and Add-on only (no commissions, no setup fees). A split by product is not shown in this release.
8. **Given** any text on the page, **Then** the word "profit" (and its Arabic equivalent) does not appear.
9. **Given** the custom period, **When** the user picks an end before the start, or a range over 366 days, **Then** the selection is rejected with a clear message and the previous valid period stays applied.
10. **Given** a period with no payments, **Then** figures show zero and charts show an empty state message (not a broken chart).
11. **Given** data is loading or fails to load, **Then** the figures and the charts show their own loading placeholder or a clear error with a Retry action, independent of each other. The two charts are fed by one request, so they load, fail and retry together; the figures are a separate request and never depend on them.

---

### User Story 3 (retired) - Restaurants sales dashboard (Priority: P3)

> **RETIRED (2026-12-02): replaced by the platform dashboards, see contracts/proposed/dashboard-platform.md (#32-#36) and contracts/ENDPOINTS.md. The page is now 'Restaurants revenue' (`/restaurants-revenue`). Do not build.** The original text below is kept only as history.

A super admin opens page 2 to compare sales and net sales across restaurants for a period and a chosen currency, using search and filters to focus on specific restaurants or branches.

**Why this priority**: Gives platform staff visibility into how restaurants perform; depends on the shared period filter and chart conventions from P2.

**Independent Test**: Use sample data with 10+ restaurants (some with branches, some with zero sales) and verify line selection rules for 0, 1, 2–4, and 5+ selected restaurants.

**Acceptance Scenarios**:

0. **Given** page 2, **Then** a currency filter is shown (default EGP, listing the currencies in use by restaurants, taken from the restaurant list itself); only restaurants whose currency equals the selected one appear in search, filter, charts and totals; no conversion between currencies is ever done; all amounts show the selected currency (a currency shown as the raw code when it has no known label).
1. **Given** the search box, **When** the user types, **Then** suggestions appear and refine with each letter typed (Arabic and English names both match, ignoring Arabic diacritics and letter variants); the matching is done in the browser over the already loaded restaurant list, with no request per keystroke; a whitespace-only query applies no filter; **When** they pick one, **Then** that restaurant becomes selected.
2. **Given** the filter button, **When** opened, **Then** it lists the names of the restaurants of the selected currency, active and inactive, with multi-select checkboxes; an inactive restaurant is labelled "inactive" in both the search suggestions and this list.
3. **Given** a restaurant picked in search, **Then** it is checked in the filter; **Given** a restaurant checked in the filter, **Then** it is shown in the search box.
4. **Given** exactly one restaurant selected that has branches, **Then** a branch filter appears allowing multiple branches to be selected; branch selections never appear in the search box.
5. **Given** zero, two or more restaurants selected, or one restaurant without branches, **Then** no branch filter is shown, and any earlier branch selection is cleared.
6. > **RETIRED (2026-12-02):** replaced by the platform dashboards (contracts/proposed/dashboard-platform.md). Original, do not build: **Given** no restaurant selected, **Then** each chart shows the top 4 restaurants by net sales (one line each) plus one line for the average per restaurant of all other restaurants, where restaurants with zero sales in the period are excluded from that average.
7. > **RETIRED (2026-12-02):** replaced by the platform dashboards (contracts/proposed/dashboard-platform.md). Original, do not build: **Given** one restaurant selected, **Then** each chart shows that restaurant's line only, scoped to the selected branches if any.
8. > **RETIRED (2026-12-02):** replaced by the platform dashboards (contracts/proposed/dashboard-platform.md). Original, do not build: **Given** 2 to 4 restaurants selected, **Then** one line per selected restaurant and no average line.
9. > **RETIRED (2026-12-02):** replaced by the platform dashboards (contracts/proposed/dashboard-platform.md). Original, do not build: **Given** more than 4 selected, **Then** the top 4 of the selected (by net sales) plus one line for the average of the remaining selected restaurants.
10. > **RETIRED (2026-12-02):** replaced by the platform dashboards (contracts/proposed/dashboard-platform.md). Original, do not build: **Given** two charts, **Then** one shows Sales and one shows Net sales (= sales − refunds − recorded restaurant expenses). "Sales" counts every non-cancelled order (the same definition as the restaurant's own dashboard) and excludes test orders. Refunds here are the restaurant's own refunds to its customers. The word "profit" never appears.
11. > **RETIRED (2026-12-02):** replaced by the platform dashboards (contracts/proposed/dashboard-platform.md). Original, do not build: **Given** the current selection, period and currency, **Then** total sales and total net sales are shown, labelled "total of N restaurants". The totals are the sum over **all** restaurants in the current selection (all restaurants of the selected currency when none is selected), not only the lines drawn: with no selection they include every restaurant of the currency, and with more than 4 selected they include every selected restaurant. N is the number of restaurants in that selection, **including restaurants with zero sales** (the average line still excludes zero-sales restaurants). One selected restaurant shows "total of 1 restaurant", whatever branches are picked.
12. > **RETIRED in part (2026-12-02):** the sales charts and totals half is replaced by the platform dashboards. **Given** a search with no match, **Then** a "no results" suggestion state is shown; **Given** a period with no sales, **Then** an empty state is shown in the charts and totals show zero.
13. > **RETIRED in part (2026-12-02):** the charts and totals half is replaced by the platform dashboards. **Given** loading or failure, **Then** the restaurant list (search and filter) has its own loading and error-with-Retry state, and the charts and totals, which are fed by one request, load, fail and retry together; a failure in one of these two groups never blanks the other.

---

### User Story 4 - Users dashboard (Priority: P4)

A super admin opens page 3 to see how many users the platform has, how fast it is growing, and to look up restaurant-side and platform users in a filterable table.

**Why this priority**: Useful operational/analytic insight, but independent of money flows and of the support workflow.

**Independent Test**: Use sample data with all user types (including users with several roles and blocked users) and verify counts, the sign-up chart, every table filter, and that no customer is ever listed, and that the paid/free card loads on its own.

**Acceptance Scenarios**:

1. **Given** page 3, **Then** figures show: number of customer accounts, restaurant owners, restaurant staff, and platform users; new sign-ups in the selected period. The customer figure is labelled "customer accounts" because a person who orders from several restaurants has one account per restaurant and is counted once per restaurant.
2. **Given** a restaurant whose subscription is paid, **Then** all its users count as "paid"; paid/free comes from the restaurant's current subscription, never from the user. The paid-vs-free figures are in their own card and load independently: a slow lookup shows only that card's loading state and never delays or blocks the other figures, the chart or the table; a failure shows an error with Retry in that card only.
3. **Given** the sign-ups chart, **Then** it shows new sign-ups over the selected period.
4. **Given** the users table, **Then** it lists restaurant owners, restaurant staff and platform users with: name, email, roles, restaurant, sign-up date, active/blocked status. A user can have several roles and all of them are shown. Active/blocked comes from the account's blocked flag (not blocked = active). A missing name, email or sign-up date is shown as "not available".
5. **Given** the table, **Then** the user can search (name/email, up to 100 characters, leading and trailing spaces ignored), page through results (20 per page by default, with 10, 20 or 50 available), and filter by user type, role (matches users holding that role among others), restaurant, paid/free, sign-up date range, and active/blocked; filters combine, and a clear-all action resets them. The restaurant filter lists all restaurants, active and inactive (inactive labelled "inactive"); the sign-up date range cannot end after today; a user with no sign-up date never matches a date filter; the table has no sort control in this release (fixed default order).
6. **Given** any part of the page, **Then** customer accounts are never listed individually and only appear as aggregate numbers.
7. **Given** any part of the page, **Then** no usage time or last-login information is shown.
8. **Given** filters returning nothing, **Then** a "no matching users" empty state is shown; given loading or failure, each section (figures, chart, table) shows independent loading and error-with-Retry states.
9. **Given** a platform user row, **Then** the restaurant cell is shown as not applicable (not blank or broken).

---

### User Story 5 - Restaurants directory (Priority: P5)

A super admin opens page 4 to browse and search all restaurants, and opens one to see its full details read-only.

**Why this priority**: Required background for P6 (the edit mode reuses these detail screens) and valuable on its own as a support reference.

**Independent Test**: Browse the sample restaurant list, sort, search, page, open a restaurant, and review every section; confirm no forbidden data appears anywhere.

**Acceptance Scenarios**:

1. **Given** page 4, **Then** restaurants appear in one table (logo, name, plan, status, branch count); there is no view toggle. The name, status and branches headers are clickable to sort (server sort, accepted by the backend); the plan header is not.
2. **Given** each card/row, **Then** it shows logo (with a placeholder if missing), name (in the current language), current plan (the product name, Ja3an or Ja3an Connect, plus paid or free), active status, and number of branches.
3. **Given** the search box, **When** the user types, **Then** the list filters by restaurant name (Arabic or English; up to 100 characters, leading and trailing spaces ignored, whitespace-only means no filter); the list is paged (20 per page by default, with 10, 20 or 50 available) and the page count/total is shown.
4. **Given** a restaurant is opened, **Then** its details are shown read-only in sections:
   - **Basics**: Arabic/English name, descriptions, logo (a single logo, no image gallery), call-center number, the six social links (Facebook, Instagram, X, YouTube, Snapchat, TikTok), domain/subdomain, cuisine/price range/business type (shown by their Arabic or English names from the platform lookup list; a code without a known name is shown as the raw code), and ordering settings: offers delivery, offers pickup, payment timing (pay later or pay first) with the pay-first hold time in minutes.
   - **Branches**: name, address, phone, branch flags (online ordering disabled, pickup disabled, delivery disabled, busy), working hours per day, delivery zones on a map, delivery fee and maximum delivery distance (shown in km).
   - **Settings**: currency; tax (the fixed 14% rate shown read-only, and whether tax is turned on); online payment on/off; cash on delivery on/off; and "restaurant under construction".
   - **Current plan**: product name (Ja3an or Ja3an Connect) and paid or free.
   - **Menu counts**: number of items and categories.
   - **Devices**: name, app type (POS or KDS), device type (Mobile or PC), model, operating system, app version, last seen, active state, activated at and deactivated at.
   - **Shifts and expenses**: shifts with status (Open, Closed, Pending approval), branch, opened by, opened at, closed at, opening cash, closing cash, expected cash, difference and its note, cash sales, non-cash sales, and reviewer; an open shift has no closing time, closing cash, expected cash or difference (shown as not available); expenses with date, category, amount and notes. A shift does not show who closed it.
5. **Given** the Shifts and expenses section, **Then** it has its own period filter (the shared one) and changing it affects only that section. Above its tables it shows the totals for the period (number of shifts, total sales, total expenses) taken from the server, and a "showing the newest" hint when a list was cut at its cap; all amounts use the restaurant's currency.
6. **Given** any screen in the portal, **Then** the following are never shown: payment provider credentials, KYC data, device tokens, IP/MAC addresses, custom script content, raw payment provider payloads, PIN codes, customers' personal data.
7. **Given** a restaurant with no branches/devices/shifts, **Then** each such section shows an empty state; given the restaurant details failing to load, **Then** the six detail sections (Basics, Branches, Settings, Current plan, Menu counts, Devices), which come from one request, fail together with one error and one Retry, while the Shifts and expenses section loads, fails and retries independently; given a restaurant that no longer exists, **Then** a "restaurant not found" state is shown.
8. **Given** no search results, **Then** an empty state is shown; given list loading or failure, a loading placeholder or error-with-Retry is shown.
9. **Given** the details page in read-only mode, **Then** no editing control is available.
10. **Given** a branch's working hours, **Then** each day (Saturday to Friday) shows from/to times, "24 hours" when the 24-hours flag is on, or "Closed" when the day has no hours; a closing time earlier than the opening time is shown as an overnight shift.
11. **Given** a branch's delivery zones, **Then** they are drawn on a map (view only); a branch without zones shows an empty state.
12. **Given** a branch's delivery fee is off, **Then** the fee shows as 0.
13. **Given** a branch with no latitude or longitude, **Then** its map shows an empty state with no marker.

---

### User Story 6 - Support requests and edit grants (Priority: P6)

A restaurant owner or manager sends a support request (free text: the problem and what to change) from the restaurant admin app. The request acts as a 7-day edit grant. Super admins see requests on page 5, start one, edit that restaurant's details on its behalf (within strict limits), and mark it done. A super admin may edit even when the restaurant's own subscription has lapsed.

**Why this priority**: It is the only write-capable flow and builds on P1 (notifications) and P5 (restaurant details), so it comes last. The sending screen in the restaurant app is out of scope; sample requests stand in for it.

**Independent Test**: With sample requests in every status and age, verify status/colour rules, both tables, tabs and counts; run a full Start → edit → Done cycle; verify expiry behaviour and the changes list.

**Acceptance Scenarios**:

_Statuses and colours_

1. **Given** a new request not yet started, **Then** its status is Gray.
2. **Given** a super admin pressed Start, **Then** its status is Yellow (in progress).
3. **Given** a request confirmed as done, **Then** its status is Green.
4. **Given** a request 7 days old (from creation) and not done, **Then** it is Expired, shown in red with an "Expired" label.
5. **Given** a Gray or Yellow request with less than 1 day remaining, **Then** it is highlighted red; the "1 day left" notification is sent exactly once to all platform users; it stays red until it becomes Green or Expired.
6. **Given** a Green request, **Then** it never turns red, regardless of age.
7. **Given** a restaurant that sent several requests, **Then** each is its own grant and several may be open at the same time (created by the existing restaurant-side `ContactUs/CreateSupport` endpoint with a message and a complaint type).
8. **Given** any request in either table or in its detail view, **Then** it shows its complaint type (Suggestion, Complaint or Support) as a small tag or column; an unknown or missing type shows a neutral label.

_Tables_

8. **Given** page 5, **Then** Table 1 "New requests" lists requests created less than 3 days ago that are Gray or Yellow.
9. **Given** a request that turns Green, **Then** it leaves Table 1 and appears in Table 2 immediately; **Given** a request older than 3 days, **Then** it is in Table 2 regardless of status.
10. **Given** Table 2 "All requests", **Then** ordering is: red (under 1 day left), then expired, then gray, then yellow, then green; the list is paged (20 per page by default, with 10, 20 or 50 available).
11. **Given** tabs at the top of Table 2 — All, Red, Expired, Gray, Yellow, Green — **Then** each shows its count and filters the table when chosen.
12. **Given** either table, **Then** its columns are: restaurant, message, sent at, time remaining, status (shown by colour and also by a text label so colour is not the only cue).
13. **Given** the 3-day table rule and the 7-day grant validity, **Then** they operate independently (e.g., a 4-day-old Gray request is in Table 2 yet can still be started; a 2-day-old request is in Table 1 and still has 5 days of validity).
14. **Given** the user arrived via a notification, **Then** the related request is brought into view and highlighted.

_Start / continue_

15. **Given** a Gray request whose grant exists, is not expired and is not done, **When** a super admin presses Start, **Then** it turns Yellow, the acting super admin is recorded as the one working on it, and that restaurant's page 4 details open in edit mode.
16. **Given** a Gray request whose grant is expired or done, **Then** Start is unavailable or rejected with a clear message.
17. **Given** two super admins press Start on the same request at nearly the same time, **Then** exactly one succeeds; the other is told who is already working on it.
18. **Given** a Yellow request, **Then** "Continue editing" is shown only to its current holder (the super admin who started it, or who last took it over); everyone else sees the name of the holder and a "Take over" action, and no edit action.
    18a. **Given** a Yellow request held by X, **When** another platform user chooses "Take over", **Then** a confirmation dialog shows "This request is being handled by X. Take it over?" with Confirm and Cancel; Cancel changes nothing.
    18b. **Given** the user confirms the takeover, **Then** the request is reassigned to them, they become the only user who can continue editing, the request stays Yellow, and that restaurant's page 4 details open in edit mode for them.
    18c. **Given** a takeover, **Then** the platform audit log records it under the request number with: from whom, to whom, and when; it also appears in the request's changes list.
    18h. **Given** a takeover is confirmed, **Then** the previous holder (only) receives a "request taken over" notification naming the new holder; clicking it opens the request on page 5; no other user is notified.
    18d. **Given** X is in edit mode when another user takes the request over, **Then** X's next change attempt is rejected with a clear message saying the request is now handled by the new holder, X's edit mode ends, and the already-saved changes remain; X is warned of unsaved changes as in scenario 25 (and the leave-page warning does not fire a second time after the forced end).
    18e. **Given** two users confirm a takeover of the same request at nearly the same time, **Then** exactly one succeeds and the other is told who now holds it; a takeover confirmed against a stale holder name (the holder changed after the dialog opened) is refused and the dialog is refreshed with the current holder.
    18f. **Given** a request that is Gray, Green or Expired, **Then** "Take over" is not offered; **Given** a Yellow request whose grant has expired between opening and confirming, **Then** the takeover is rejected with a clear message.
    18g. **Given** the current holder views their own Yellow request, **Then** "Take over" is not shown to them.

_Edit mode_

19. **Given** edit mode, **Then** a banner shows: request number, restaurant, the owner's message, and time remaining (continuously updated).
20. **Given** edit mode, **Then** these are editable: basics (names, descriptions, logo, call-center number, the six social links, cuisine and price range chosen from the platform lookup lists, ordering settings; not the domain or business type); existing branches' names, addresses, phones and branch flags; working hours (per-day from/to and 24-hours flag; a closed day has no hours); location; delivery settings (fee on/off, fee, maximum distance); settings (currency, tax on/off, online payment, cash on delivery, under construction); devices (rename, deactivate). Only the fields the user actually changed are validated, so a restaurant with older values (a short call-center number, a non-https link, a short name) can be saved without touching them.
    20a. **Given** a branch location change, **Then** the chosen point must be inside Egypt, otherwise it is rejected with a clear message and nothing is saved; the branch's addresses are kept unchanged by a location change.
    20a1. **Given** edit mode on a branch's location, **When** the user clicks on the map, **Then** the marker moves to that point and the latitude and longitude fields are filled with it; typing a valid latitude or longitude moves the marker too (either input updates the other).
    20a2. **Given** edit mode on a branch's location, **When** the user clicks the map outside Egypt (or types a point outside Egypt), **Then** the point is rejected in the browser with a clear message, the marker and fields keep the last valid point, and no request is sent; the server rule `OutsideEgypt` remains authoritative and its rejection is shown inline too.
    20b. **Given** a device is deactivated, **Then** the user is told that its sessions end immediately and that it can only be used again with a new activation code (there is no reactivation).
21. **Given** edit mode, **Then** these remain read-only: current plan, menu counts, shifts and expenses, the domain, the business type, the tax rate (fixed 14%), the branches' city/governorate/country, main-branch and disabled state, and delivery zones (shown on a map, no add, edit or delete in this release).
22. **Given** edit mode, **Then** branches cannot be added or deleted.
23. **Given** a change made in edit mode, **Then** it is saved immediately and recorded in the platform audit log with the request number and the acting super admin.
24. **Given** a restaurant whose own subscription has lapsed, **Then** a super admin working under a valid grant can still edit everything that is editable; the lapsed subscription never blocks a change.
25. **Given** unsaved or in-flight changes, **When** the user tries to leave the page, **Then** a leave-page warning is shown.
    25a. **Given** a save is still in progress, **When** the user presses Done, **Then** Done is blocked until the save finishes.
26. **Given** the Done button, **When** pressed, **Then** the question "Did you finish all the changes requested in the message?" is asked; **Yes** turns the request Green, closes the grant and ends edit mode; **No** returns to editing.
27. **Given** the grant expires while editing (or a change is attempted after expiry), **Then** the change is rejected with a clear message, edit mode ends, and the request shows Expired.
28. **Given** a request that is not started by the current user, **When** they open its restaurant, **Then** the details are read-only.

_History and notifications_

29. **Given** a Green or Expired request, **Then** opening it shows the list of changes made under that request (what was changed, by whom, when; no before/after values), paged, newest first.
30. **Given** a new request is created, **Then** all platform users get a "new support request" notification; **Given** a grant reaches 1 day left, **Then** all platform users get a "support grant expires in 1 day" notification (once).
31. **Given** no requests, loading, or failure, **Then** each table shows an empty, loading, or error-with-Retry state independently.

### Edge Cases

- The user's time zone differs from Africa/Cairo: all periods, "today", and time-remaining are still computed in Cairo time.
- A request crosses the 1-day-left boundary while page 5 is open: the portal asks the server once for a fresh copy of the tables and counts, so its colour and table position update without the user reloading the page, and the notification arrives once.
- A request crosses the 3-day boundary while page 5 is open: the same single refresh moves it to Table 2 without the user reloading the page.
- Several requests cross a boundary at the same moment, or a notification arrives, the tab becomes visible again, the live connection reconnects, or the user starts, takes over or completes a request: the tables and counts are refreshed once (coalesced), never once per row.
- The super admin holding a request signs out or becomes unavailable: the request stays Yellow and attributed to them until another platform user takes it over, or it is done or expires.
- Language is switched mid-flow (including during edit mode): unsaved typed text is preserved, and only labels, messages and calendar wording change.
- A restaurant has Arabic text but no English name (or vice versa): the available value is shown rather than a blank.
- A user with several roles, or a user whose sign-up date, name or email is missing: all roles are shown and missing values show "not available".
- A restaurant has a currency other than the one selected on page 2: it is simply left out; no conversion is attempted. A restaurant with no currency at all (`currency: null`) is left out of every currency-specific dashboard, shows a dash in the directory and is never treated as EGP; passing its id explicitly is 400 `SuperAdmin.Dashboard.CurrencyMismatch`.
- The paid/free lookup is slow or fails: only the paid/free card (and the paid/free table filter) is affected; the rest of page 3 loads normally.
- A payment has several failed attempts: each attempt counts once in the failed-payments figure.
- A non-platform account signs in: it never reaches any page and no session is kept.
- Notification references a request that no longer exists or is inaccessible: a clear "request not found" state is shown.
- Network loss during an edit: the change is not shown as saved; an error with Retry is shown; the leave-page warning applies.
- Silent session renewal fails during edit mode: no change is lost silently; the user is warned about unsaved work (with a way to copy the typed text) before being returned to sign-in.
- A restaurant is inactive: it still appears in search and filters on pages 2 and 3 labelled "inactive".
- A restaurant has older stored values (a short call-center number, a non-https social link, a short name): they can be saved untouched; only fields the user changed are validated.
- A selected restaurant is deleted or a branch no longer belongs to the selected restaurant while a page is open: the missing restaurant is dropped from the selection (or the branch pick is cleared) and the page reloads; a removed restaurant opened directly shows a "restaurant not found" state.
- A restaurant's cuisine, price range or business type code has no entry in the lookup list: the raw code is shown.
- Large lists (many restaurants, users, requests): paging keeps screens responsive; no screen requires loading everything at once.
- Custom date range exactly 366 days is accepted; 367 is rejected; a single-day range (start = end) is accepted.
- Mobile width: tables become scrollable or stacked without hiding status or time remaining.

## Requirements _(mandatory)_

### Functional Requirements

**Access & shell (P1)**

- **FR-001**: Users MUST sign in with username and password protected by reCAPTCHA, using the platform's existing login; reCAPTCHA is handled exactly like the restaurant admin app (ja3an.fe.admin), and in addition the submit action MUST stay disabled until a challenge result exists, with a clear captcha-failed message if the challenge cannot load. The refusal of a non-platform account (FR-003) MUST be demonstrable on sample data with a restaurant-owner account.
- **FR-002**: The system MUST admit only users holding a platform role (SystemOwner, SystemAdmin, SystemSupport); all three get identical full access to all pages.
- **FR-003**: Any account may sign in through the shared login, so after a successful sign-in the portal MUST check the account's roles; for a user without a platform role it MUST cancel the sign-in (revoke the issued credentials), keep no session, and show the "this portal is for platform staff only" message.
- **FR-004**: Every page except sign-in MUST be inaccessible to unauthenticated visitors. After a successful sign-in the portal MUST send the user to the page they originally asked for only when the saved return address is an internal path of the portal (starts with a single `/`, not `//`, no scheme, no backslash, and names a known page); any other value (external, protocol-relative, `javascript:` or unknown) MUST be ignored and the user lands on page 1 (`/revenue`).
- **FR-005**: Sessions MUST renew silently while possible; when renewal is impossible the user MUST see a session-expired message and be returned to sign-in.
- **FR-006**: Users MUST be able to log out from the profile menu, ending the session at once (no confirmation question).
- **FR-007**: The portal's stored session and preferences MUST be isolated from the restaurant admin app (ja3an.fe.admin) on the same machine.
- **FR-008**: The sidebar MUST list the 5 pages, highlight the current one, collapse to icons on desktop, and act as an overlay on mobile.
- **FR-009**: The header MUST provide a language toggle, notification bell, and profile menu with logout.
- **FR-010**: The language toggle MUST switch language and layout direction together, persist across visits, and default to Arabic.
- **FR-011**: All text, labels, messages, and date wording (month and day names, including in every calendar picker, with Saturday as the first day of the week in Arabic, and on every chart axis) MUST be fully available in both Arabic and English and MUST follow the language switch at once; digits MUST be Latin (0-9) in both languages, exactly like ja3an.fe.admin.
- **FR-012**: The notification bell MUST show an unread badge (exact up to 99, "99+" above, hidden at zero), a dropdown of the latest notifications, mark-as-read and mark-all-as-read, and MUST update in real time without page refresh.
- **FR-013**: Clicking a support-related notification (new request, 1 day left, request taken over) MUST mark it read and open the related request on page 5.

**Cross-cutting**

- **FR-014**: The shared period filter MUST offer Today, Last 7 days (today minus 6 days to today), Last 30 days (today minus 29 days to today), This month (the 1st of the month to today), and Custom (calendar start/end, max 366 days, end not before start), computed in Africa/Cairo time.
- **FR-015**: Every page, section and chart MUST define a loading state, an empty state, and an error state with a Retry action; one section failing MUST NOT blank the whole page.
- **FR-016**: Pages 1–5 MUST work end to end on realistic sample data, and the switch from sample data to real data MUST NOT require any visible UI change.
- **FR-017**: The word "profit" (and its Arabic equivalent) MUST NOT appear anywhere in the portal.
- **FR-018**: Monetary amounts MUST be shown with their currency and consistent decimal formatting. This includes every amount in a restaurant's details (page 4: branch delivery fee, shift cash figures and sales, expenses, totals), which use the restaurant's own currency.
- **FR-019**: Status MUST NOT be conveyed by colour alone; each status has a text label as well.
- **FR-020**: The portal MUST be usable on desktop and mobile widths.

**Revenue dashboard (P2)**

- **FR-021**: Page 1 MUST show, for the selected period: total revenue including VAT; revenue excluding VAT; the VAT amount; number of paying restaurants; number of failed payment attempts. It MUST NOT show refunds or net income in this release.
- **FR-022**: Revenue including VAT MUST be the sum of the successful payments' amounts. Revenue excluding VAT MUST be the sum of each payment's stored excluding-VAT amount (the payment amount with 14% VAT removed, rounded per payment when recorded), and the VAT amount MUST be the sum of each payment's stored VAT; so including = excluding + VAT always holds, and the excluding-VAT total is not a rounding of the including-VAT total.
- **FR-023**: Only successful payments MUST count as revenue; failed payments MUST be counted only as failed payment attempts, never as revenue; Ja3an revenue comes only from restaurant subscriptions and add-ons (no order commissions, no setup fees).
- **FR-024**: Page 1 MUST include a revenue-over-time chart (a line including VAT, a line excluding VAT) and a revenue-by-payment-type chart (New subscription, Renewal, Plan change, Add-on).

**Restaurants sales dashboard (P3)**

- **FR-025**: Page 2 MUST offer search-as-you-type with suggestions refreshing on each keystroke, matched in the browser over the loaded list of all restaurants (active and inactive; inactive ones labelled "inactive"), narrowed to the restaurants of the selected currency, using Arabic-normalised matching; the currency list comes from the same restaurant list; picking a suggestion selects that restaurant.
- **FR-026**: Page 2 MUST offer a filter listing the names of the restaurants of the selected currency (active and inactive, inactive labelled) with multi-select, kept two-way synchronized with the search selection. (The users filter on page 3 lists all restaurants, active and inactive.)
- **FR-027**: A multi-select branch filter MUST appear only when exactly one restaurant is selected and it has branches; branch selections MUST NOT appear in the search box.
- **FR-028** (RETIRED 2026-12-02): > **RETIRED (2026-12-02): replaced by the platform dashboards, see contracts/proposed/dashboard-platform.md (#32-#36) and contracts/ENDPOINTS.md. The page is now 'Restaurants revenue' (`/restaurants-revenue`). Do not build.** Original: Page 2 MUST show a Sales chart and a Net sales chart (net sales = sales − refunds − recorded restaurant expenses). Sales MUST count every non-cancelled order and exclude test orders.
- **FR-029** (RETIRED 2026-12-02, includes the top-4 rule): > **RETIRED (2026-12-02): replaced by the platform dashboards, see contracts/proposed/dashboard-platform.md (#32-#36) and contracts/ENDPOINTS.md. The page is now 'Restaurants revenue' (`/restaurants-revenue`). Do not build.** Original: Line selection MUST follow these rules: none selected → top 4 restaurants by net sales among restaurants with sales plus one average line for all others with sales (zero-sales restaurants are never in the top 4 and are excluded from the average); one selected → that restaurant only (scoped to selected branches); 2–4 selected → one line each, no average; more than 4 selected → top 4 of the selection plus the average of the remaining selected.
- **FR-030** (RETIRED 2026-12-02): > **RETIRED (2026-12-02): replaced by the platform dashboards, see contracts/proposed/dashboard-platform.md (#32-#36) and contracts/ENDPOINTS.md. The page is now 'Restaurants revenue' (`/restaurants-revenue`). Do not build.** Original: Page 2 MUST show total sales and total net sales for the current selection, period and currency, labelled "total of N restaurants". The totals MUST be the sum over all restaurants in the current selection (all restaurants of the selected currency when none is selected; every selected restaurant when more than 4 are selected), never the sum of only the drawn lines. N MUST count all restaurants in the selection, including those with zero sales; the average line keeps excluding zero-sales restaurants.

**Users dashboard (P4)**

- **FR-031**: Page 3 MUST show counts of customer accounts (labelled per restaurant), restaurant owners, restaurant staff, and platform users; new sign-ups in the period; and users of paid vs free restaurants (derived from the restaurant's current subscription).
- **FR-032**: Page 3 MUST show a chart of new sign-ups over the period.
- **FR-033**: Page 3 MUST include a paged table (20 per page by default, with 10, 20 or 50 available) of restaurant owners, restaurant staff and platform users (name, email, roles, restaurant, sign-up date, active/blocked) with search and filters by user type, role, restaurant (all restaurants, active and inactive), paid/free, sign-up date range (not after today), and active/blocked; there is no sort control in this release.
- **FR-034**: Customer accounts MUST NEVER be listed individually; they appear only as aggregate numbers.
- **FR-035**: The portal MUST NOT show usage time or last-login information.

**Restaurants directory (P5)**

- **FR-036**: Page 4 MUST list restaurants in one table (no cards, no view toggle), with search and paging (20 per page by default, with 10, 20 or 50 available); columns are logo, name, current plan (product name plus paid/free), active status, and number of branches. The name, active and branch-count headers sort on the server (ACCEPTED by the backend as additive: see `contracts/proposed/restaurants-list-sort.md`); the plan column is not sortable because the plan comes from Kill Bill for the visible page only. The default order is name, then id.
- **FR-037**: Opening a restaurant MUST show read-only sections: Basics, Branches, Settings, Current plan, Menu counts, Devices, Shifts and expenses (with its own period filter), with the fields listed in User Story 5 (view-only delivery-zones map, per-day working hours, ordering settings, branch flags, call-center number, six social links, devices, shifts and expenses fields). Each section is its own page: Basics at `/restaurants/:id`, then `/branches`, `/settings`, `/plan`, `/menu`, `/devices`, `/shifts`, with a section navigation under the restaurant name; edit mode uses the same sections under `/restaurants/:id/edit/:grantId`, opens on Basics, and warns before leaving a section with unsaved changes.
- **FR-038**: The portal MUST NEVER show payment provider credentials, KYC data, device tokens, IP/MAC addresses, custom script content, raw payment provider payloads, PIN codes, or customers' personal data, anywhere.

**Support requests and edit grants (P6)**

- **FR-039**: Each support request MUST act as an edit grant valid for 7 days from creation; a restaurant MAY have several open grants at the same time. Each request carries a complaint type (`suggestion`, `complaint` or `support`) that MUST be shown in the New requests table, the All requests table and the request detail view, with a neutral label for an unknown or missing value.
- **FR-040**: Request statuses MUST be Gray (new), Yellow (in progress), Green (done), Expired (7 days passed, not done; red with "Expired" label); a Gray/Yellow request with under 1 day remaining MUST be highlighted red until it becomes Green or Expired; Green MUST never turn red.
- **FR-041**: A "support grant expires in 1 day" notification MUST be sent exactly once per request, and a "new support request" notification MUST be sent on creation, both to all platform users.
- **FR-042**: Page 5 MUST show Table 1 "New requests" (created < 3 days ago, Gray or Yellow) and Table 2 "All requests" (turned Green, or older than 3 days regardless of status), ordered red, expired, gray, yellow, green, with tabs and counts for All, Red, Expired, Gray, Yellow, Green. Membership, order and tab counts come from the server and are never recomputed by the browser alone.
- **FR-043**: Both tables MUST show restaurant, message, sent at, time remaining, and status colour; table placement (3-day rule) and grant validity (7-day rule) MUST be independent.
- **FR-044**: Table placement, colours, tab counts and time remaining MUST update without the user reloading the page as time passes or state changes. The tables and counts are server-authoritative: when a row on screen crosses a boundary (1 day, 3 days or 7 days, by server time), the portal MUST trigger one coalesced refetch of the affected tables and counts; Table 1 and Table 2 MUST also be refetched (coalesced) when a notification ping arrives, when the browser tab becomes visible again, when the live connection reconnects, and after the user's own Start, Take over or Done. Time remaining itself ticks locally between refetches.
- **FR-045**: Start MUST be allowed only when the grant exists, is not expired, and is not done; it MUST turn the request Yellow, record the starting super admin, and open the restaurant in edit mode; concurrent starts MUST resolve to exactly one winner.
- **FR-046**: A Yellow request MUST offer "Continue editing" only to its current holder (the starter or the latest taker-over); others MUST see who holds it, have no edit access, and be offered "Take over".
- **FR-046a**: Any platform user other than the current holder MUST be able to take over a Yellow, non-expired request after confirming the dialog "This request is being handled by X. Take it over?" (X = current holder). On confirm the request MUST be reassigned to the new user, remain Yellow, and only the new holder MUST be able to edit.
- **FR-046b**: Every takeover MUST be recorded in the platform audit log under the request number with from whom, to whom, and when, and MUST be shown in the request's changes list.
- **FR-046c**: Concurrent takeovers, or a takeover based on an outdated holder, MUST resolve to exactly one holder; the losing user MUST be told who holds the request. A previous holder's later change attempts MUST be rejected with a clear message and their edit mode MUST end.
- **FR-046d**: On takeover the system MUST send a "request taken over" notification to the previous holder only, naming the new holder and linking to the request.
- **FR-047**: Edit mode MUST show a banner with request number, restaurant, the owner's message, and live time remaining.
- **FR-048**: Edit mode MUST allow editing: basics except domain and business type (cuisine and price range chosen from the platform lookup lists); existing branches' names, addresses, phones and branch flags; working hours; location (inside Egypt only, addresses kept); delivery settings; settings (currency, tax on/off, online payment, cash on delivery, under construction); devices (rename, deactivate). It MUST keep read-only: current plan, menu counts, shifts and expenses, domain, business type, tax rate, branch city/governorate/country, main-branch and disabled state, and delivery zones. Branches MUST NOT be added or deleted.
- **FR-049**: Every change MUST be saved immediately and recorded in the platform audit log with the request number and acting super admin (no before/after values).
- **FR-050** _(removed: the number is kept unused so FR numbers stay stable)_.
- **FR-051**: Unsaved or in-flight changes MUST trigger a leave-page warning.
- **FR-052**: Pressing Done MUST ask "Did you finish all the changes requested in the message?"; Yes MUST turn the request Green and close the grant.
- **FR-053**: When a grant expires, any further change MUST be rejected with a clear message and edit mode MUST end.
- **FR-054**: Green and Expired requests MUST show the list of changes made under them (what, who, when; no before/after values), paged, newest first.
- **FR-055**: Page 2 MUST offer a currency filter (default EGP) and MUST include only restaurants whose currency equals the selected one, with no currency conversion. A restaurant with no currency (`currency: null`) matches no currency (EGP included) and is excluded; the UI shows a dash for it.
- **FR-056**: The paid-vs-free users figures on page 3 MUST be in their own card that loads (and fails, and retries) independently of the other figures, the chart and the table.
- **FR-057**: The users table MUST show every role a user holds, and active/blocked MUST come from the account's blocked flag; a missing name, email or sign-up date MUST show as "not available".
- **FR-058**: Customers MUST be counted and labelled as customer accounts (per restaurant), not as distinct people.
- **FR-059**: The restaurant's Devices section MUST show name, app type (POS/KDS), device type (Mobile/PC), model, operating system and its version, app version, last seen, active state, activated at and deactivated at; the Shifts section MUST show a branch column, status (Open/Closed/Pending approval), opened by, opened at, closed at, opening/closing/expected cash, difference and its note, cash and non-cash sales, and reviewer (never a "closed by"), where an open shift has no closing time, closing cash, expected cash or difference; expenses MUST show date, category, amount and notes. Above the shifts and expenses tables the section MUST show the totals for the selected period (number of shifts, total sales, total expenses), taken from the server and not recomputed from the listed rows. When the shifts or expenses list is cut at its cap, the totals still cover the whole selected period and a "showing the newest" hint is shown.
- **FR-060**: Basics MUST show and (in edit mode) allow editing of: call-center number; cuisine and price range (options and Arabic/English labels from the platform lookup lists, raw code when a label is unknown); ordering settings (offers delivery, offers pickup, payment timing pay-later/pay-first, pay-first hold minutes); and the six social links (Facebook, Instagram, X, YouTube, Snapchat, TikTok). Online payment on/off, cash on delivery on/off and restaurant under construction are shown and edited in the Settings section, not in Basics. In edit mode only fields the user changed are validated, so older stored values can be saved untouched. The logo MUST be a single image (JPG or PNG, max 2 MB) and its address is never altered by the portal; there is no image gallery.
- **FR-061**: Working hours MUST be shown and edited per day (Saturday to Friday) with from/to and a 24-hours flag; a closed day has no hours; saving MUST send all seven days.
- **FR-062**: Each branch's delivery zones MUST be shown on a map, view-only; the portal MUST NOT offer adding, editing or deleting zones in this release. In edit mode the same map lets the user set the branch location by clicking it (the marker moves and latitude/longitude fill in), and the latitude/longitude fields stay editable, each updating the other; a clicked or typed point outside Egypt MUST be rejected in the browser with a clear message (bounding-box courtesy check; the server's `OutsideEgypt` is authoritative) and nothing saved. The location save re-sends the branch's current address and addressAr.
- **FR-063**: A super admin working under a valid grant MUST be able to edit even when the restaurant's subscription has lapsed.
- **FR-064**: Dates, times and numbers MUST use Latin digits in both languages, exactly like ja3an.fe.admin, with month names and day names in the current language, including in the calendar pickers (Arabic month and day names, Saturday first, Latin digits), re-applied whenever the language changes.
- **FR-065**: Settings MUST show the fixed 14% tax rate read-only and allow editing only the tax on/off toggle (plus currency, online payment, cash on delivery and under construction); there is no "tax included" option. Branch flags (online ordering disabled, pickup disabled, delivery disabled, busy) MUST be shown and, in edit mode, editable; delivery distance MUST be shown in km.

### Key Entities

- **Platform User (super admin)**: a staff member with one of three platform roles (SystemOwner, SystemAdmin, SystemSupport); identified by name; can start and work on support requests.
- **Restaurant**: a Ja3an customer business; has bilingual name and descriptions, a single logo, call-center number, six social links, domain/subdomain, classification (cuisine, price, business type), ordering settings (delivery, pickup, payment timing, hold minutes), online payment and cash-on-delivery settings, under-construction flag, currency and tax settings, one current subscription (product name plus paid/free), branches, devices, menu counts, shifts and expenses.
- **Branch**: belongs to a restaurant; name, address, phone, flags (online ordering disabled, pickup disabled, delivery disabled, busy), per-day working hours (with 24-hours flag), location, delivery zones, delivery fee and maximum distance.
- **Delivery Zone**: belongs to a branch; a map area; view-only in this release.
- **Device**: belongs to a restaurant; name, app type (POS/KDS), device type (Mobile/PC), model, operating system, app version, last seen, active state, activated/deactivated times; can be renamed or deactivated in edit mode.
- **Subscription Plan**: the restaurant's current plan: product name (Ja3an or Ja3an Connect) and paid or free; read from the billing system's current subscription state.
- **Payment**: a restaurant's payment to Ja3an for a subscription or add-on; has a payment type (New subscription, Renewal, Plan change, Add-on), an amount including VAT, a stored amount excluding VAT and a stored VAT portion (rounded per payment). A **failed payment attempt** is one failed try to pay.
- **Sales Record** (RETIRED 2026-12-02 with the sales page): a restaurant's non-cancelled, non-test orders, its refunds to customers and recorded expenses, in the restaurant's currency.
- **Shift / Expense**: a shift (status, opener, cash figures, reviewer) and an expense (date, category, amount, notes) belonging to a restaurant.
- **User Account (restaurant-side or customer)**: customer accounts (one per restaurant) appear only in aggregate; owners, staff and platform users appear in the users table with all their roles, restaurant, sign-up date, active/blocked.
- **Notification**: addressed to platform users; type (new support request / grant expires in 1 day / request taken over), read state, and a reference to a support request.
- **Support Request (Edit Grant)**: restaurant, owner's message, created time, 7-day validity, status (Gray/Yellow/Green/Expired), red-highlight state, the current holder (starter or latest taker-over), completion time.
- **Change Record (audit entry)**: belongs to a support request; either a change (what was changed, acting super admin, time, request number) or a takeover (from whom, to whom, time, request number).

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: A platform staff member can go from the sign-in screen to a loaded page 1 in under 30 seconds on a normal connection.
- **SC-002**: 100% of sign-in attempts by non-platform users (restaurant users, customers) are refused with the staff-only message and leave no usable session.
- **SC-003**: Switching language changes 100% of visible text and layout direction instantly (under 1 second) with no untranslated text on any of the 5 pages, and the choice is retained on the next visit.
- **SC-004**: A new notification appears in the bell within 5 seconds of being created, without any page refresh.
- **SC-005**: Revenue figures on page 1 match the underlying sample values exactly in 100% of checked periods: including VAT = the sum of the payments' amounts, excluding VAT = the sum of each payment's own excluding-VAT amount, VAT amount = the sum of each payment's own VAT (so including = excluding + VAT, and a multi-payment period may differ by a cent from rounding the total).
- **SC-006**: Changing the period or selection on pages 1–3 updates all figures and charts within 2 seconds for sample data volumes.
- **SC-007**: For every restaurant selection size (0, 1, 2–4, 5+), the lines shown on page 2 match the rules, and the totals equal the sum over all restaurants in the selection with a correct "total of N restaurants" count, in 100% of tested cases.
- **SC-008**: Using the sample customer data, 0 individual customers are ever listed, and none of the forbidden fields (credentials, KYC, tokens, IP/MAC, script content, raw payment payloads, PINs, customer personal data) appears on any screen.
- **SC-009**: A super admin can locate a specific restaurant and open its full details in under 30 seconds.
- **SC-010**: A super admin can complete a full request cycle (open request, Start, make a change, Done) in under 3 minutes for a single small change.
- **SC-011**: 100% of changes made in edit mode produce a change-list entry carrying the request number and acting super admin; 100% of changes attempted after expiry (or a location outside Egypt) are rejected with a clear message and nothing saved.
- **SC-012**: Request colours, table placement, tab counts and time remaining are correct in 100% of tested age/status combinations (server-authoritative), and after a boundary (1 day, 3 days, 7 days) is crossed the tables and counts are refreshed once (coalesced) so they are correct without the user reloading the page.
- **SC-013**: Every page and chart displays a defined loading, empty, and error state in 100% of tested failure cases, and a failure in one section never blanks other sections; charts fed by one request fail and retry together, and each such group is independent of the rest of its page.
- **SC-014**: Each of the 6 user stories can be demonstrated on its own, using sample data only, without any of the later stories being present.
- **SC-015**: Switching from sample data to real data requires zero visible UI changes.
- **SC-016**: On page 2, 100% of tested currency selections show only restaurants of that currency, with no converted amounts; a restaurant with no currency never appears under any currency.
- **SC-017**: The paid-vs-free card on page 3 never delays the other sections: in tests with that lookup slowed or failing, 100% of the other figures, the chart and the table still load normally.
- **SC-018**: 100% of numbers and dates on all pages use Latin digits in both languages.

## Assumptions

- **Platform-wide permission**: all three platform roles get identical access; there is no per-page or per-role restriction within the portal.
- **Existing capabilities**: sign-in, session renewal, and the notifications inbox/real-time channel already exist and can be reused; notification types for this portal are added to that existing channel. The shared sign-in accepts any account and does not enforce reCAPTCHA, so the portal does the platform-role check itself (see Clarifications). Pages 1–5 and the support-request lifecycle have no server support yet and are served from sample data until they do.
- **Sample data realism**: sample data includes restaurants with and without branches, free and paid plans, zero-sales restaurants, failed payment attempts, payments of every payment type, restaurants in different currencies (several in the default currency plus at least one other, and exactly one with no currency, 'Delta Dates'), inactive restaurants, a platform account, a restaurant-owner account and a customer account on the sign-in screen so the refusal is demonstrable, cancelled and test orders (excluded from sales), several payments whose per-payment rounding differs from rounding their total, a restaurant with older stored values (short call-center number, non-https link, short name), users with several roles, blocked users, and support requests in every status and age band, in both Arabic and English.
- **Sample-data notifications**: until server support exists, sample support-request notifications can be generated locally so P1 and P6 notification behaviour is demonstrable.
- **Default period**: Last 30 days is preselected on pages 1–3 and on the shifts section; this is not specified in the request and is a reasonable default.
- **Page size**: tables and card lists show 20 items per page by default, with 10, 20 and 50 available.
- **Several open grants**: sample data holds at least one restaurant with two open requests and requests of every complaint type; the demonstration timer may pick any active restaurant.
- **Default restaurant view**: cards are the default view on page 4 on first visit.
- **Currency**: platform revenue on page 1 is in EGP (the currency of subscription payments); page 2 amounts are in the selected restaurant currency (default EGP) with no conversion (a restaurant with no currency has none and is excluded); a restaurant's own currency is shown wherever its data is displayed.
- **Request numbering**: each support request has a human-readable sequential number shown in tables, the edit banner and the audit log.
- **Stuck requests**: if the holder of a request becomes unavailable, any other platform user can take it over (see Clarifications); no approval from the holder is needed, and there is no limit on how many times a request can be taken over. Takeover does not extend the 7-day grant validity.
- **No plan limits in edit mode**: none of the editable actions in this portal is bounded by the restaurant's plan; a super admin may edit even when the subscription has lapsed.
- **Done is final**: a request marked Done cannot be reopened in this release.
- **Time-based status**: Expired status, red highlighting and table placement are decided by the server from the request's creation time and the server clock, using absolute durations (7 days = 168 h, 1 day = 24 h, 3 days = 72 h) that do not depend on daylight-saving changes or on the viewer's local clock; the portal only ticks the displayed time remaining and asks the server again when a boundary is crossed.
- **Out of scope**: the restaurant-side "send support request" button (ja3an.fe.admin, a later feature); all backend work; push notifications (bell and real-time only); before/after values of changes; usage time and last login; cost calculation; editing the subscription plan, the menu, or shifts and expenses; adding or deleting branches; changing the domain or the business type; editing delivery zones; an image gallery.

### Deferred, pending backend support

- **Subscription refunds and net income**: the backend does not store refunds of subscription payments, so refunds and net income are not on page 1 in this release.
- **Revenue split by product (Ja3an / Ja3an Connect)**: the product of a payment is not stored; the split is by payment type for now and a product split is a later enhancement.
- **Delivery-zone editing**: zones are view-only on a map; adding, editing and deleting zones is a later feature.
- **Local subscription-state mirror**: paid/free and plan name are read live from the billing system's subscription lookup (cached by the backend for about 5 minutes). The first paid/free count or filter over all restaurants may be slow but must be correct, which is why that card loads independently. A local mirror is a proposed later optimisation, pending a team decision.

### Open questions

- **Delivery distance unit**: the backend does not document the unit of the maximum delivery distance; metres are assumed and the portal shows kilometres. To be confirmed by the team.
- **Audit without before/after values**: a product decision, but it deviates from constitution section 8; the team lead decides whether to accept it or require before/after values.
- **reCAPTCHA is not enforced by the backend**: sign-in accepts requests without a valid reCAPTCHA result; this is a security risk for the team lead (the portal behaves exactly like ja3an.fe.admin).
- **(RETIRED 2026-12-02 with FR-029) Line selection is done only by the server**: the page draws exactly the lines it receives (FR-029); a ranking or average mistake on the server would show wrong lines with no client-side cross-check. The sample data reproduces the rules and is tested, but the real function needs its own tests; recorded as a backend contract risk.
- **Number of restaurants (at most 200)**: the assumption that the whole restaurant list (active and inactive) is small enough to load once for search, filters and the currency list is still unverified by the backend.
