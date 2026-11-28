# Feature Specification: Ja3an Super Admin Portal

**Feature Branch**: `feature/superadmin-portal`

**Created**: 2026-11-28

**Status**: Draft

**Input**: User description: "Ja3an Super Admin Portal (`ja3an.fe.superadmin`): one specification covering the whole portal, organized as 6 prioritized, independently testable user stories (P1 to P6) so implementation can proceed one story at a time."

## Overview

A web portal for Ja3an platform staff (roles: SystemOwner, SystemAdmin, SystemSupport), referred to as "super admins". All three roles have the same full access to every page (one platform-level permission). Restaurant users and customers must never get in.

- **Languages**: Arabic (right-to-left) is the default; English (left-to-right) is fully supported. Every piece of text exists in both languages.
- **Layout**: a sidebar listing the 5 pages, and a header with a language toggle, a notification bell, and a profile menu with logout.
- **Pages**: (1) Platform revenue, (2) Restaurants sales, (3) Users, (4) Restaurants directory, (5) Support requests.
- **Time zone**: all dates, periods, "today", "this month" and time-remaining values use Africa/Cairo time.
- **Data availability**: sign-in, session refresh and the notifications inbox are existing, real capabilities. Data for pages 1–5 does not exist on the server yet, so the portal MUST work end to end against realistic sample data, and that sample data MUST be switchable off later, without any visible UI change, once the real data is available.

### Shared Period Filter

Used on pages 1, 2, 3 and on the shifts section of a restaurant's details (page 4). It offers preset buttons **Today**, **Last 7 days**, **Last 30 days**, **This month**, and **Custom**. Custom opens a calendar to pick a start date and an end date. The maximum custom range is 366 days; the end date cannot be before the start date. The default preset is Last 30 days (see Assumptions).

## Clarifications

### Session 2026-11-28

- Decision (from the product owner): a Yellow (in-progress) support request can be taken over by any other platform user through a "Take over" action. A confirmation dialog names the current holder ("This request is being handled by X. Take it over?"). On confirm, the request is reassigned to the new user, only the new holder can continue editing, and the takeover (from whom, to whom, when) is recorded in the audit log under the request number. This replaces the earlier assumption that a stuck request ends only by Done or expiry.
- Q: When a request is taken over, should the previous holder be told right away? → A: Yes. Only the previous holder gets a "request taken over" bell notification (not all platform users); clicking it opens the request on page 5.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Foundation: sign-in, shell, notifications, language (Priority: P1)

A platform staff member signs in with username and password (protected by reCAPTCHA), lands in the portal shell, navigates between the 5 pages, switches language, and receives notifications about support requests in real time.

**Why this priority**: Nothing else can be used or demonstrated without secure access, the navigation shell, and bilingual support. It also delivers the notification channel that P6 depends on.

**Independent Test**: Sign in as a platform user, a restaurant user, and a customer; navigate the sidebar; toggle language; trigger sample notifications and interact with the bell. Fully testable with empty placeholder pages for 1–5.

**Acceptance Scenarios**:

1. **Given** a user holding a platform role, **When** they submit valid credentials and pass reCAPTCHA, **Then** they are signed in and land on page 1.
2. **Given** a user with valid credentials but no platform role (restaurant user or customer), **When** they sign in, **Then** they see a clear message "this portal is for platform staff only" and are NOT signed in (no session is kept, no page is reachable).
3. **Given** invalid credentials or a failed reCAPTCHA, **When** they submit, **Then** a clear error is shown and no session is created.
4. **Given** a signed-in user whose session is about to expire, **When** the session can be renewed, **Then** it renews silently without interrupting what they are doing.
5. **Given** a session that cannot be renewed, **When** the user next acts, **Then** they see a session-expired message and are returned to the sign-in page.
6. **Given** a signed-in user, **When** they choose Logout in the profile menu, **Then** the session ends and they return to sign-in; protected pages are no longer reachable.
7. **Given** an unauthenticated visitor, **When** they open any page address directly, **Then** they are sent to sign-in and, after a successful sign-in, to the page they asked for.
8. **Given** the sidebar on desktop, **When** the user collapses it, **Then** it shows icons only; **When** on a mobile-width screen, **Then** it appears as an overlay that opens from the header and closes after choosing a page.
9. **Given** any page, **Then** the sidebar highlights the current page.
10. **Given** the language toggle, **When** switched, **Then** all text, the layout direction (RTL/LTR), and date/number formatting change at once, and the choice is remembered on the next visit. First-time visitors see Arabic.
11. **Given** unread notifications, **Then** the bell shows an unread badge with the exact count up to 99 and "99+" above that; the badge is hidden at zero.
12. **Given** the bell is opened, **Then** a dropdown lists the latest notifications (newest first) with type, text, and time; the user can mark one as read, or mark all as read, and the badge updates immediately.
13. **Given** the portal is open, **When** a new notification is created elsewhere, **Then** it appears in the bell without a page refresh.
14. **Given** a "new support request", "support grant expires in 1 day" or "request taken over" notification, **When** the user clicks it, **Then** it is marked read and page 5 opens showing that related request.
15. **Given** the portal and the restaurant admin app (ja3an.fe.admin) are both used on the same machine and browser, **When** a user signs in or out of one, **Then** the other's session and settings are unaffected.

---

### User Story 2 - Platform revenue dashboard (Priority: P2)

A super admin opens page 1 to see Ja3an's own income for a chosen period: how much came from restaurant subscriptions and add-ons, how much was refunded, and the net result.

**Why this priority**: It is the highest-value business view and has the simplest data shape; it also establishes the shared period filter and chart conventions reused by P3 and P4.

**Independent Test**: Open page 1 with sample data, change periods, and check every figure and chart against known sample values.

**Acceptance Scenarios**:

1. **Given** page 1, **Then** the shared period filter is shown with the default preset selected, and all figures and charts reflect that period.
2. **Given** a period, **Then** the page shows: total revenue including VAT; revenue excluding VAT; amounts refunded to restaurants; net income; number of paying restaurants; number of failed payments.
3. **Given** total revenue including VAT of 1,140.00, **Then** revenue excluding VAT is 1,000.00 (VAT is 14%, is not Ja3an's money, and is removed from the figure).
4. **Given** revenue excluding VAT of 1,000.00 and refunds of 100.00, **Then** net income is 900.00 (net income = revenue excluding VAT − refunds).
5. **Given** payments with mixed outcomes, **Then** only successful payments count toward revenue; failed payments count only in the failed-payments figure.
6. **Given** the revenue-over-time chart, **Then** it shows two lines (including VAT, excluding VAT) across the selected period.
7. **Given** the revenue-by-product chart, **Then** it breaks revenue down by Ja3an, Ja3an Connect, and add-ons only (no commissions, no setup fees).
8. **Given** any text on the page, **Then** the word "profit" (and its Arabic equivalent) does not appear.
9. **Given** the custom period, **When** the user picks an end before the start, or a range over 366 days, **Then** the selection is rejected with a clear message and the previous valid period stays applied.
10. **Given** a period with no payments, **Then** figures show zero and charts show an empty state message (not a broken chart).
11. **Given** data is loading or fails to load, **Then** figures and each chart show their own loading placeholder or a clear error with a Retry action, independent of the others.

---

### User Story 3 - Restaurants sales dashboard (Priority: P3)

A super admin opens page 2 to compare sales and net sales across restaurants for a period, using search and filters to focus on specific restaurants or branches.

**Why this priority**: Gives platform staff visibility into how restaurants perform; depends on the shared period filter and chart conventions from P2.

**Independent Test**: Use sample data with 10+ restaurants (some with branches, some with zero sales) and verify line selection rules for 0, 1, 2–4, and 5+ selected restaurants.

**Acceptance Scenarios**:

1. **Given** the search box, **When** the user types, **Then** suggestions appear and refine with each letter typed (Arabic and English names both match); **When** they pick one, **Then** that restaurant becomes selected.
2. **Given** the filter button, **When** opened, **Then** it lists all restaurant names with multi-select checkboxes.
3. **Given** a restaurant picked in search, **Then** it is checked in the filter; **Given** a restaurant checked in the filter, **Then** it is shown in the search box.
4. **Given** exactly one restaurant selected that has branches, **Then** a branch filter appears allowing multiple branches to be selected; branch selections never appear in the search box.
5. **Given** zero, two or more restaurants selected, or one restaurant without branches, **Then** no branch filter is shown, and any earlier branch selection is cleared.
6. **Given** no restaurant selected, **Then** each chart shows the top 4 restaurants by net sales (one line each) plus one line for the average per restaurant of all other restaurants, where restaurants with zero sales in the period are excluded from that average.
7. **Given** one restaurant selected, **Then** each chart shows that restaurant's line only, scoped to the selected branches if any.
8. **Given** 2 to 4 restaurants selected, **Then** one line per selected restaurant and no average line.
9. **Given** more than 4 selected, **Then** the top 4 of the selected (by net sales) plus one line for the average of the remaining selected restaurants.
10. **Given** two charts, **Then** one shows Sales and one shows Net sales (= sales − refunds − recorded restaurant expenses); cancelled orders and test orders are excluded from both. The word "profit" never appears.
11. **Given** the current selection and period, **Then** total sales and total net sales figures are shown and match the charts' data.
12. **Given** a search with no match, **Then** a "no results" suggestion state is shown; **Given** a period with no sales, **Then** an empty state is shown in the charts and totals show zero.
13. **Given** loading or failure, **Then** each chart and the totals show independent loading and error-with-Retry states.

---

### User Story 4 - Users dashboard (Priority: P4)

A super admin opens page 3 to see how many users the platform has, how fast it is growing, and to look up restaurant-side and platform users in a filterable table.

**Why this priority**: Useful operational/analytic insight, but independent of money flows and of the support workflow.

**Independent Test**: Use sample data with all user types and verify counts, the sign-up chart, every table filter, and that no customer is ever listed.

**Acceptance Scenarios**:

1. **Given** page 3, **Then** figures show: number of customers, restaurant owners, restaurant staff, and platform users; new sign-ups in the selected period; users belonging to paid restaurants vs free restaurants.
2. **Given** a restaurant whose subscription is paid, **Then** all its users count as "paid"; paid/free comes from the restaurant's subscription, never from the user.
3. **Given** the sign-ups chart, **Then** it shows new sign-ups over the selected period.
4. **Given** the users table, **Then** it lists restaurant owners, restaurant staff and platform users with: name, email, role, restaurant, sign-up date, active/blocked status.
5. **Given** the table, **Then** the user can search (name/email), page through results, and filter by user type, role, restaurant, paid/free, sign-up date range, and active/blocked; filters combine, and a clear-all action resets them.
6. **Given** any part of the page, **Then** customers are never listed individually and only appear as aggregate numbers.
7. **Given** any part of the page, **Then** no usage time or last-login information is shown.
8. **Given** filters returning nothing, **Then** a "no matching users" empty state is shown; given loading or failure, each section (figures, chart, table) shows independent loading and error-with-Retry states.
9. **Given** a platform user row, **Then** the restaurant cell is shown as not applicable (not blank or broken).

---

### User Story 5 - Restaurants directory (Priority: P5)

A super admin opens page 4 to browse and search all restaurants, and opens one to see its full details read-only.

**Why this priority**: Required background for P6 (the edit mode reuses these detail screens) and valuable on its own as a support reference.

**Independent Test**: Browse the sample restaurant list in both views, search, page, open a restaurant, and review every section; confirm no forbidden data appears anywhere.

**Acceptance Scenarios**:

1. **Given** page 4, **Then** restaurants appear as cards or as full-width rows, with a toggle between the two; the choice is remembered across visits (default: cards).
2. **Given** each card/row, **Then** it shows logo (with a placeholder if missing), name (in the current language), current plan, active status, and number of branches.
3. **Given** the search box, **When** the user types, **Then** the list filters by restaurant name (Arabic or English); the list is paged and the page count/total is shown.
4. **Given** a restaurant is opened, **Then** its details are shown read-only in sections: **Basics** (Arabic/English name, descriptions, logo and images, social links, domain/subdomain, cuisine/price/business type, ordering settings); **Branches** (name, address, phone, working hours, delivery zones, delivery fees and distance); **Settings** (currency, tax); **Current plan**; **Menu counts** (number of items and categories); **Devices** (name, type, last seen); **Shifts and expenses**.
5. **Given** the Shifts and expenses section, **Then** it has its own period filter (the shared one) and changing it affects only that section.
6. **Given** any screen in the portal, **Then** the following are never shown: payment provider credentials, KYC data, device tokens, IP/MAC addresses, custom script content, raw payment provider payloads, PIN codes, customers' personal data.
7. **Given** a restaurant with no branches/devices/shifts, **Then** each such section shows an empty state; given section data failing to load, **Then** only that section shows an error with Retry.
8. **Given** no search results, **Then** an empty state is shown; given list loading or failure, a loading placeholder or error-with-Retry is shown.
9. **Given** the details page in read-only mode, **Then** no editing control is available.

---

### User Story 6 - Support requests and edit grants (Priority: P6)

A restaurant owner or manager sends a support request (free text: the problem and what to change) from the restaurant admin app. The request acts as a 7-day edit grant. Super admins see requests on page 5, start one, edit that restaurant's details on its behalf (within strict limits), and mark it done.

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
7. **Given** a restaurant with an open (Gray/Yellow, not expired) grant, **Then** a second open grant cannot exist for it at the same time.

_Tables_

8. **Given** page 5, **Then** Table 1 "New requests" lists requests created less than 3 days ago that are Gray or Yellow.
9. **Given** a request that turns Green, **Then** it leaves Table 1 and appears in Table 2 immediately; **Given** a request older than 3 days, **Then** it is in Table 2 regardless of status.
10. **Given** Table 2 "All requests", **Then** ordering is: red (about to expire), then expired, then gray, then yellow, then green.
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
    18d. **Given** X is in edit mode when another user takes the request over, **Then** X's next change attempt is rejected with a clear message saying the request is now handled by the new holder, X's edit mode ends, and the already-saved changes remain; X is warned of unsaved changes as in scenario 25.
    18e. **Given** two users confirm a takeover of the same request at nearly the same time, **Then** exactly one succeeds and the other is told who now holds it; a takeover confirmed against a stale holder name (the holder changed after the dialog opened) is refused and the dialog is refreshed with the current holder.
    18f. **Given** a request that is Gray, Green or Expired, **Then** "Take over" is not offered; **Given** a Yellow request whose grant has expired between opening and confirming, **Then** the takeover is rejected with a clear message.
    18g. **Given** the current holder views their own Yellow request, **Then** "Take over" is not shown to them.

_Edit mode_

19. **Given** edit mode, **Then** a banner shows: request number, restaurant, the owner's message, and time remaining (continuously updated).
20. **Given** edit mode, **Then** these are editable: basics (except the domain); existing branches' info, phone, working hours, location, delivery settings, and adding/editing/deleting of delivery zones; settings (currency, tax); devices (rename, deactivate).
21. **Given** edit mode, **Then** these remain read-only: current plan, menu counts, shifts and expenses, and the domain.
22. **Given** edit mode, **Then** branches cannot be added or deleted.
23. **Given** a change made in edit mode, **Then** it is saved immediately and recorded in the platform audit log with the request number and the acting super admin.
24. **Given** a change that would exceed the restaurant's subscription plan limits, **Then** it is rejected, nothing is saved, and a clear message explains the limit.
25. **Given** unsaved or in-flight changes, **When** the user tries to leave the page, **Then** a leave-page warning is shown.
26. **Given** the Done button, **When** pressed, **Then** the question "Did you finish all the changes requested in the message?" is asked; **Yes** turns the request Green, closes the grant and ends edit mode; **No** returns to editing.
27. **Given** the grant expires while editing (or a change is attempted after expiry), **Then** the change is rejected with a clear message, edit mode ends, and the request shows Expired.
28. **Given** a request that is not started by the current user, **When** they open its restaurant, **Then** the details are read-only.

_History and notifications_

29. **Given** a Green or Expired request, **Then** opening it shows the list of changes made under that request (what was changed, by whom, when; no before/after values).
30. **Given** a new request is created, **Then** all platform users get a "new support request" notification; **Given** a grant reaches 1 day left, **Then** all platform users get a "support grant expires in 1 day" notification (once).
31. **Given** no requests, loading, or failure, **Then** each table shows an empty, loading, or error-with-Retry state independently.

### Edge Cases

- The user's time zone differs from Africa/Cairo: all periods, "today", and time-remaining are still computed in Cairo time.
- A request crosses the 1-day-left boundary while page 5 is open: its colour and table position update without a refresh, and the notification arrives once.
- A request crosses the 3-day boundary while page 5 is open: it moves to Table 2 without a refresh.
- The super admin holding a request signs out or becomes unavailable: the request stays Yellow and attributed to them until another platform user takes it over, or it is done or expires.
- Language is switched mid-flow (including during edit mode): unsaved typed text is preserved.
- A restaurant has Arabic text but no English name (or vice versa): the available value is shown rather than a blank.
- Notification references a request that no longer exists or is inaccessible: a clear "request not found" state is shown.
- Network loss during an edit: the change is not shown as saved; an error with Retry is shown; the leave-page warning applies.
- Silent session renewal fails during edit mode: no change is lost silently; the user is told and returned to sign-in after unsaved work is surfaced.
- Large lists (many restaurants, users, requests): paging keeps screens responsive; no screen requires loading everything at once.
- Custom date range exactly 366 days is accepted; 367 is rejected; a single-day range (start = end) is accepted.
- Mobile width: tables become scrollable or stacked without hiding status or time remaining.

## Requirements _(mandatory)_

### Functional Requirements

**Access & shell (P1)**

- **FR-001**: Users MUST sign in with username and password protected by reCAPTCHA, using the platform's existing login.
- **FR-002**: The system MUST admit only users holding a platform role (SystemOwner, SystemAdmin, SystemSupport); all three get identical full access to all pages.
- **FR-003**: Users without a platform role MUST see a clear "this portal is for platform staff only" message and MUST NOT be left signed in.
- **FR-004**: Every page except sign-in MUST be inaccessible to unauthenticated visitors.
- **FR-005**: Sessions MUST renew silently while possible; when renewal is impossible the user MUST see a session-expired message and be returned to sign-in.
- **FR-006**: Users MUST be able to log out from the profile menu, ending the session.
- **FR-007**: The portal's stored session and preferences MUST be isolated from the restaurant admin app (ja3an.fe.admin) on the same machine.
- **FR-008**: The sidebar MUST list the 5 pages, highlight the current one, collapse to icons on desktop, and act as an overlay on mobile.
- **FR-009**: The header MUST provide a language toggle, notification bell, and profile menu with logout.
- **FR-010**: The language toggle MUST switch language and layout direction together, persist across visits, and default to Arabic.
- **FR-011**: All text, labels, messages, dates and numbers MUST be fully available in both Arabic and English.
- **FR-012**: The notification bell MUST show an unread badge (exact up to 99, "99+" above, hidden at zero), a dropdown of the latest notifications, mark-as-read and mark-all-as-read, and MUST update in real time without page refresh.
- **FR-013**: Clicking a support-related notification (new request, 1 day left, request taken over) MUST mark it read and open the related request on page 5.

**Cross-cutting**

- **FR-014**: The shared period filter MUST offer Today, Last 7 days, Last 30 days, This month, and Custom (calendar start/end, max 366 days, end not before start), computed in Africa/Cairo time.
- **FR-015**: Every page, section and chart MUST define a loading state, an empty state, and an error state with a Retry action; one section failing MUST NOT blank the whole page.
- **FR-016**: Pages 1–5 MUST work end to end on realistic sample data, and the switch from sample data to real data MUST NOT require any visible UI change.
- **FR-017**: The word "profit" (and its Arabic equivalent) MUST NOT appear anywhere in the portal.
- **FR-018**: Monetary amounts MUST be shown with their currency and consistent decimal formatting.
- **FR-019**: Status MUST NOT be conveyed by colour alone; each status has a text label as well.
- **FR-020**: The portal MUST be usable on desktop and mobile widths.

**Revenue dashboard (P2)**

- **FR-021**: Page 1 MUST show, for the selected period: total revenue including VAT; revenue excluding VAT; amounts refunded to restaurants; net income; number of paying restaurants; number of failed payments.
- **FR-022**: Revenue excluding VAT MUST equal revenue including VAT with 14% VAT removed; net income MUST equal revenue excluding VAT minus refunds.
- **FR-023**: Only successful payments MUST count as revenue; Ja3an revenue comes only from restaurant subscriptions and add-ons (no order commissions, no setup fees).
- **FR-024**: Page 1 MUST include a revenue-over-time chart (a line including VAT, a line excluding VAT) and a revenue-by-product chart (Ja3an, Ja3an Connect, add-ons).

**Restaurants sales dashboard (P3)**

- **FR-025**: Page 2 MUST offer search-as-you-type with suggestions refreshing on each keystroke; picking a suggestion selects that restaurant.
- **FR-026**: Page 2 MUST offer a filter listing all restaurant names with multi-select, kept two-way synchronized with the search selection.
- **FR-027**: A multi-select branch filter MUST appear only when exactly one restaurant is selected and it has branches; branch selections MUST NOT appear in the search box.
- **FR-028**: Page 2 MUST show a Sales chart and a Net sales chart (net sales = sales − refunds − recorded restaurant expenses), excluding cancelled and test orders.
- **FR-029**: Line selection MUST follow these rules: none selected → top 4 restaurants by net sales plus one average line for all others (zero-sales restaurants excluded from the average); one selected → that restaurant only (scoped to selected branches); 2–4 selected → one line each, no average; more than 4 selected → top 4 of the selection plus the average of the remaining selected.
- **FR-030**: Page 2 MUST show total sales and total net sales for the current selection and period.

**Users dashboard (P4)**

- **FR-031**: Page 3 MUST show counts of customers, restaurant owners, restaurant staff, and platform users; new sign-ups in the period; and users of paid vs free restaurants (derived from the restaurant's subscription).
- **FR-032**: Page 3 MUST show a chart of new sign-ups over the period.
- **FR-033**: Page 3 MUST include a paged table of restaurant owners, restaurant staff and platform users (name, email, role, restaurant, sign-up date, active/blocked) with search and filters by user type, role, restaurant, paid/free, sign-up date range, and active/blocked.
- **FR-034**: Customers MUST NEVER be listed individually; they appear only as aggregate numbers.
- **FR-035**: The portal MUST NOT show usage time or last-login information.

**Restaurants directory (P5)**

- **FR-036**: Page 4 MUST list restaurants as cards or full-width rows with a toggle (choice remembered), search, and paging; each shows logo, name, current plan, active status, and number of branches.
- **FR-037**: Opening a restaurant MUST show read-only sections: Basics, Branches, Settings, Current plan, Menu counts, Devices, Shifts and expenses (with its own period filter), with the fields listed in User Story 5.
- **FR-038**: The portal MUST NEVER show payment provider credentials, KYC data, device tokens, IP/MAC addresses, custom script content, raw payment provider payloads, PIN codes, or customers' personal data, anywhere.

**Support requests and edit grants (P6)**

- **FR-039**: Each support request MUST act as an edit grant valid for 7 days from creation; a restaurant MUST have at most one open grant at a time.
- **FR-040**: Request statuses MUST be Gray (new), Yellow (in progress), Green (done), Expired (7 days passed, not done; red with "Expired" label); a Gray/Yellow request with under 1 day remaining MUST be highlighted red until it becomes Green or Expired; Green MUST never turn red.
- **FR-041**: A "support grant expires in 1 day" notification MUST be sent exactly once per request, and a "new support request" notification MUST be sent on creation, both to all platform users.
- **FR-042**: Page 5 MUST show Table 1 "New requests" (created < 3 days ago, Gray or Yellow) and Table 2 "All requests" (turned Green, or older than 3 days regardless of status), ordered red, expired, gray, yellow, green, with tabs and counts for All, Red, Expired, Gray, Yellow, Green.
- **FR-043**: Both tables MUST show restaurant, message, sent at, time remaining, and status colour; table placement (3-day rule) and grant validity (7-day rule) MUST be independent.
- **FR-044**: Table placement, colours and time remaining MUST update without a page refresh as time passes or state changes.
- **FR-045**: Start MUST be allowed only when the grant exists, is not expired, and is not done; it MUST turn the request Yellow, record the starting super admin, and open the restaurant in edit mode; concurrent starts MUST resolve to exactly one winner.
- **FR-046**: A Yellow request MUST offer "Continue editing" only to its current holder (the starter or the latest taker-over); others MUST see who holds it, have no edit access, and be offered "Take over".
- **FR-046a**: Any platform user other than the current holder MUST be able to take over a Yellow, non-expired request after confirming the dialog "This request is being handled by X. Take it over?" (X = current holder). On confirm the request MUST be reassigned to the new user, remain Yellow, and only the new holder MUST be able to edit.
- **FR-046b**: Every takeover MUST be recorded in the platform audit log under the request number with from whom, to whom, and when, and MUST be shown in the request's changes list.
- **FR-046d**: On takeover the system MUST send a "request taken over" notification to the previous holder only, naming the new holder and linking to the request.
- **FR-046c**: Concurrent takeovers, or a takeover based on an outdated holder, MUST resolve to exactly one holder; the losing user MUST be told who holds the request. A previous holder's later change attempts MUST be rejected with a clear message and their edit mode MUST end.
- **FR-047**: Edit mode MUST show a banner with request number, restaurant, the owner's message, and live time remaining.
- **FR-048**: Edit mode MUST allow editing: basics except domain; existing branches' info, phone, working hours, location, delivery settings, and delivery zones (add/edit/delete); settings (currency, tax); devices (rename, deactivate). It MUST keep read-only: current plan, menu counts, shifts and expenses, domain. Branches MUST NOT be added or deleted.
- **FR-049**: Every change MUST be saved immediately and recorded in the platform audit log with the request number and acting super admin.
- **FR-050**: A change exceeding the restaurant's subscription plan limits MUST be rejected with a clear message and not saved.
- **FR-051**: Unsaved or in-flight changes MUST trigger a leave-page warning.
- **FR-052**: Pressing Done MUST ask "Did you finish all the changes requested in the message?"; Yes MUST turn the request Green and close the grant.
- **FR-053**: When a grant expires, any further change MUST be rejected with a clear message and edit mode MUST end.
- **FR-054**: Green and Expired requests MUST show the list of changes made under them (what, who, when; no before/after values).

### Key Entities

- **Platform User (super admin)**: a staff member with one of three platform roles (SystemOwner, SystemAdmin, SystemSupport); identified by name; can start and work on support requests.
- **Restaurant**: a Ja3an customer business; has bilingual name and descriptions, media, social links, domain/subdomain, classification (cuisine, price, business type), ordering settings, currency and tax settings, one current subscription plan, branches, devices, menu counts, shifts and expenses.
- **Branch**: belongs to a restaurant; name, address, phone, working hours, location, delivery zones, delivery fees and distance.
- **Delivery Zone**: belongs to a branch; area with fee/distance rules; can be added, edited and deleted in edit mode.
- **Device**: belongs to a restaurant; name, type, last seen, active state; can be renamed or deactivated in edit mode.
- **Subscription Plan**: the restaurant's current plan, paid or free, with limits that bound what edits are allowed.
- **Payment**: a restaurant's payment to Ja3an for a subscription or add-on; successful, failed, or refunded; includes VAT portion.
- **Sales Record**: a restaurant's order revenue, refunds, recorded expenses; cancelled and test orders excluded.
- **User Account (restaurant-side or customer)**: customers appear only in aggregate; owners and staff appear in the users table with role, restaurant, sign-up date, active/blocked.
- **Notification**: addressed to platform users; type (new support request / grant expires in 1 day), read state, and a reference to a support request.
- **Support Request (Edit Grant)**: restaurant, owner's message, created time, 7-day validity, status (Gray/Yellow/Green/Expired), red-highlight state, the current holder (starter or latest taker-over), completion time.
- **Change Record (audit entry)**: belongs to a support request; either a change (what was changed, acting super admin, time, request number) or a takeover (from whom, to whom, time, request number).

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: A platform staff member can go from the sign-in screen to a loaded page 1 in under 30 seconds on a normal connection.
- **SC-002**: 100% of sign-in attempts by non-platform users (restaurant users, customers) are refused with the staff-only message and leave no usable session.
- **SC-003**: Switching language changes 100% of visible text and layout direction instantly (under 1 second) with no untranslated text on any of the 5 pages, and the choice is retained on the next visit.
- **SC-004**: A new notification appears in the bell within 5 seconds of being created, without any page refresh.
- **SC-005**: Revenue figures on page 1 match the underlying sample values exactly (VAT-exclusive = VAT-inclusive ÷ 1.14; net income = VAT-exclusive − refunds) in 100% of checked periods.
- **SC-006**: Changing the period or selection on pages 1–3 updates all figures and charts within 2 seconds for sample data volumes.
- **SC-007**: For every restaurant selection size (0, 1, 2–4, 5+), the lines shown on page 2 match the rules in 100% of tested cases.
- **SC-008**: Using the sample customer data, 0 individual customers are ever listed, and none of the forbidden fields (credentials, KYC, tokens, IP/MAC, script content, raw payment payloads, PINs, customer personal data) appears on any screen.
- **SC-009**: A super admin can locate a specific restaurant and open its full details in under 30 seconds.
- **SC-010**: A super admin can complete a full request cycle (open request, Start, make a change, Done) in under 3 minutes for a single small change.
- **SC-011**: 100% of changes made in edit mode produce a change-list entry carrying the request number and acting super admin; 100% of changes attempted after expiry or beyond plan limits are rejected with a clear message and nothing saved.
- **SC-012**: Request colours, table placement, tab counts and time remaining are correct in 100% of tested age/status combinations, and update without refresh when a boundary (1 day, 3 days, 7 days) is crossed.
- **SC-013**: Every page and chart displays a defined loading, empty, and error state in 100% of tested failure cases, and a failure in one section never blanks other sections.
- **SC-014**: Each of the 6 user stories can be demonstrated on its own, using sample data only, without any of the later stories being present.
- **SC-015**: Switching from sample data to real data requires zero visible UI changes.

## Assumptions

- **Platform-wide permission**: all three platform roles get identical access; there is no per-page or per-role restriction within the portal.
- **Existing capabilities**: sign-in (with reCAPTCHA), session renewal, and the notifications inbox/real-time channel already exist and can be reused; notification types for this portal are added to that existing channel. Pages 1–5 and the support-request lifecycle have no server support yet and are served from sample data until they do.
- **Sample data realism**: sample data includes restaurants with and without branches, free and paid plans, zero-sales restaurants, failed/refunded payments, and support requests in every status and age band, in both Arabic and English.
- **Sample-data notifications**: until server support exists, sample support-request notifications can be generated locally so P1 and P6 notification behaviour is demonstrable.
- **Default period**: Last 30 days is preselected on pages 1–3 and on the shifts section; this is not specified in the request and is a reasonable default.
- **Default restaurant view**: cards are the default view on page 4 on first visit.
- **Currency**: amounts are shown in the platform's operating currency; restaurants' own currency is shown only where a restaurant's data is displayed.
- **Request numbering**: each support request has a human-readable sequential number shown in tables, the edit banner and the audit log.
- **Stuck requests**: if the holder of a request becomes unavailable, any other platform user can take it over (see Clarifications); no approval from the holder is needed, and there is no limit on how many times a request can be taken over. Takeover does not extend the 7-day grant validity.
- **Plan limits**: the set of plan limits (e.g., number of branches/zones/devices) is defined by each restaurant's subscription plan; the portal only surfaces rejections and messages.
- **Done is final**: a request marked Done cannot be reopened in this release.
- **Time-based status**: Expired status, red highlighting and table placement are derived from the request's creation time in Africa/Cairo time, not from the viewer's local clock.
- **Out of scope**: the restaurant-side "send support request" button (ja3an.fe.admin, a later feature); all backend work; push notifications (bell and real-time only); before/after values of changes; usage time and last login; cost or profit calculation; editing the subscription plan, the menu, or shifts and expenses; adding or deleting branches; changing the domain.
