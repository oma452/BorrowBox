# BorrowBox: Campus Micro-Lending Service

Project report. This Markdown copy has the same content as [`report.pdf`](report.pdf) (compiled from [`report.tex`](report.tex)) and the Word version [`report.docx`](report.docx).

Omar Shibl, 231147, omar.mohamed190@msa.edu.eg  
Ahmed Walid, 220953, ahmed.walid5@msa.edu.eg

**CSE5531/CSE362c | Web Design Concepts | Dr. Ahmed Ayoub**  
Department of Computer Systems Engineering, MSA University  
Fall 2026

Repository: <https://github.com/oma452/BorrowBox> (branch `main`)

## 1. Executive Summary

BorrowBox is a small web application that lets students borrow everyday campus items, such as chargers, adapters, calculators and lab kits, for up to three days, and lets staff review and track each loan. It covers the three required journeys end to end: a student browses and filters the catalogue (J1), submits a borrowing request that the server validates and stores (J2), and staff move the request from Pending to Approved, Picked up and Returned, or to Rejected (J3).

The application runs locally on Node.js with an Express REST API and a SQLite database file, so data survives a restart. The browser interface is built from plain HTML, CSS and JavaScript modules, with responsive layouts and keyboard support. Nineteen automated tests pass, a recorded run of the real server passed all 28 of its HTTP and database checks, and the main security controls (role checks, CSRF tokens, password hashing, safe session cookies) are each tied to a test, a recorded response or the code that sets them up. All evidence is in [`docs/evidence/`](evidence/README.md), grouped into `ui`, `http`, `validation`, `quality` and `security`.

## 2. Introduction

### 2.1 Background and problem

Students often need a small item for a day or two and have no reliable way to find out who has one, whether it is available, or how to borrow it. Requests are made informally, items are promised to two people at once, and nobody tracks whether they come back. BorrowBox gives students one place to see what is available and ask for it, and gives staff one place to approve loans and track each item from pickup to return.

### 2.2 Users

- **Students** browse items, submit borrowing requests and follow the status of their own requests.

- **Staff** review requests, record pickup and return, and manage the inventory.

### 2.3 Scope

**Included:** item catalogue with search and filters (category, availability); borrowing request form with server-side validation; persistent storage of items and requests with create, read, update and delete operations; two roles (student and staff) enforced by the server; the staff approval, rejection, pickup and return workflow; responsive and accessible interface; automated tests for the validation rules and access control.

**Excluded:** payments or deposits; email or SMS notifications; university single sign-on; barcode or QR scanning; reviews or ratings; cloud hosting (the application runs locally). The full scope is in [`docs/scope.md`](scope.md).

## 3. System Design

### 3.1 System structure

BorrowBox has three layers (Figure 1). The browser loads one HTML page and a set of JavaScript ES modules that hold the interface state and call the API. The Express server answers JSON requests, checks the session and role, validates input and applies the business rules. SQLite stores users, items, requests and sessions in one file on disk.

![Architecture: browser, Express API and SQLite database](figures/architecture.png)

*Figure 1: Architecture: browser, Express API and SQLite database.*

The front-end modules each have one responsibility: `state.js` holds the single state object (user, CSRF token, items, the search and filter selections, current view); `api.js` sends requests and adds the CSRF header; `catalog.js`, `forms.js` and `dashboard.js` render the catalogue, the request form and the staff console; `ui.js` handles the modal, focus and messages; `main.js` wires the events. Each event updates the state, the data is fetched or derived from that state, and the view is rendered from it again, so the screen matches the stored data.

### 3.2 Design decisions

- **Server-side validation is the authority.** The browser’s date fields help the user, but every rule is checked again on the server before any data changes.

- **Built-in SQLite (`node:sqlite`).** One file on disk, no separate database server, and data survives a restart. The overlap check and the insert run in one transaction so two requests cannot both pass.

- **Roles enforced on the server.** The interface hides staff controls from students, but `requireRole` on each route is what stops them (401 without login, 403 for the wrong role).

- **Pending requests may overlap; approved ones may not.** Students can ask for popular items freely; staff approval rechecks availability, so only one approved or active loan can hold an item at a time.

- **Plain JavaScript modules, no framework.** The state, event and rendering flow stays visible and easy to explain.

### 3.3 API and validation

| Method | Route | Who | Purpose |
|---|---|---|---|
| GET | `/api/auth/csrf` | anyone | CSRF token for the session |
| POST | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` | anyone | Account and session; sign-in and registration are rate limited |
| GET | `/api/items` | anyone | J1: list, search, filter by category and availability |
| GET | `/api/items/:id` | anyone | J1: item details and booked dates |
| GET, POST, PATCH, DELETE | `/api/staff/items`, `/api/items`, `/api/items/:id` | staff | Inventory management, including inactive items |
| GET | `/api/requests` | signed in | Own requests (student), or all filtered by status (staff) |
| POST | `/api/requests` | student | J2: submit a borrowing request |
| PATCH | `/api/requests/:id` | staff | J3: change a request's status |

*Table 1: Main API routes (`src/app.js`).*

The server answers a rejected request with a status code and an error code in the JSON body: 400 `VALIDATION_ERROR` (return before pickup, longer than 3 days, pickup in the past, missing contact details), 404 `ITEM_UNAVAILABLE`, 409 `DUPLICATE_REQUEST`, `BOOKING_CONFLICT` or `INVALID_TRANSITION`, 401 when not signed in and 403 for the wrong role. Each rule and the test that checks it are listed in [`docs/evidence/validation/README.md`](evidence/validation/README.md).

### 3.4 Data model and request status flow

- **users**: name, email (unique), bcrypt password hash, role (`student` or `staff`).

- **items**: name (unique), category, description, location, condition, active flag.

- **requests**: student, item, pickup and return dates (the database also checks return >= pickup), contact details, status, staff note, timestamps.

- **sessions**: session data with an expiry time; expired sessions are pruned.

The catalogue seed, and demo accounts in development mode only, are created by `src/db.js` on first start, so a fresh checkout reproduces the same data. Figure 2 shows the allowed status changes (`ALLOWED_TRANSITIONS` in `src/app.js`); any other change is answered with 409.

![Request status flow](figures/status-flow.png)

*Figure 2: Request status flow. A new request always starts as Pending.*

## 4. Results and Discussion

### 4.1 Complete journeys: recorded HTTP and database evidence

To show each journey from browser action to stored data and back, a recording script is used (`scripts/record-evidence.mjs`). It starts the real server on a fresh database file, sends the same requests the browser sends, and reads the database rows directly before and after. It was run at commit `146b395` on 22 December 2026, and all 28 checks passed. Its output is saved as  
[`docs/evidence/http/api-and-database.md`](evidence/http/api-and-database.md). Table 2 lists the checks that test an HTTP status code.

- **J1:** the filtered `GET` request and its 200 JSON response, the same records read from the `items` table, and an empty result for a search with no matches.

- **J2:** five invalid submissions answered 400 or 404 with an error message, and the row count shows nothing was saved; the valid submission answered 201 and its stored row has status `pending`; a duplicate answered 409; another student’s overlapping request answered 409. A 201 alone does not prove the result, so the stored row is checked too.

- **Restart:** the server was stopped, a request while it was down was refused, and after a restart on the same file the request was still returned by the API and still in the table.

- **J3:** `PATCH` answered 401 without login and 403 for a student, with the row unchanged; the stored row and the item’s availability before and after approval; Approved to Returned answered 409 with the row unchanged; Picked up and Returned answered 200; the student’s own list shows the final status.

| Journey | Check | Expected | Actual | Result |
|---|---|---|---|---|
| J1 | `GET /api/items` | 200 | 200 | Pass |
| J1 | Filtered `GET` (category and availability) | 200 | 200 | Pass |
| J1 | Item details `GET /api/items/:id` | 200 | 200 | Pass |
| J2 | Five invalid submissions (return before pickup, longer than 3 days, pickup in the past, missing contact, unknown item) | 4xx | 4xx | Pass |
| J2 | Valid request | 201 | 201 | Pass |
| J2 | Duplicate overlapping request | 409 | 409 | Pass |
| J2 | Overlap with an approved booking | 409 | 409 | Pass |
| J3 | `PATCH` without login | 401 | 401 | Pass |
| J3 | `PATCH` as a student | 403 | 403 | Pass |
| J3 | Staff approve | 200 | 200 | Pass |
| J3 | Invalid transition (Approved to Returned) | 409 | 409 | Pass |
| J3 | Picked up | 200 | 200 | Pass |
| J3 | Returned | 200 | 200 | Pass |

*Table 2: Status-code checks from the recorded run. The other checks in that run cover stored rows, availability and the restart.*

### 4.2 The journeys in the browser

The screenshots in Figures 3–5 were provided by Louai Shible on 22 December 2026 and taken in Chrome. The record in [`docs/evidence/ui/manual-checks.md`](evidence/ui/manual-checks.md) says what each of the 14 screenshots shows; where a picture shows less than its step asks, the recorded run above holds the rest.

![Electronics and Available now ticked: two cards.](evidence/ui/screenshots/j1-filtered.png)  
Electronics and *Available now* ticked: two cards.

![A search with no matches shows the empty-state message.](evidence/ui/screenshots/j1-empty.png)  
A search with no matches shows the empty-state message.

*Figure 3: J1 browse and filter.*

![The labelled borrow form, signed in as the student.](evidence/ui/screenshots/j2-form.png)  
The labelled borrow form, signed in as the student.

![Confirmation: request #1 is pending staff review.](evidence/ui/screenshots/j2-confirmation.png)  
Confirmation: request #1 is pending staff review.

![My requests still shows request #1. The picture cannot show the restart itself; that is in the recorded run.](evidence/ui/screenshots/j2-after-restart.png)  
*My requests* still shows request #1. The picture cannot show the restart itself; that is in the recorded run.

*Figure 4: J2 submit a borrowing request.*

![Staff console filtered by Pending, request #1.](evidence/ui/screenshots/j3-pending-filter.png)  
Staff console filtered by Pending, request #1.

![After approval, the student sees request #1 as Approved.](evidence/ui/screenshots/j3-student-view.png)  
After approval, the student sees request #1 as Approved.

*Figure 5: J3 staff review.*

### 4.3 Interface, accessibility and compatibility

The interface uses labelled form fields, ARIA labels and live regions (`public/index.html`), responsive layouts with breakpoints at 1000, 700 and 390 px (`public/styles.css`), and keyboard support: focus moves into an opened form, Tab and Shift+Tab stay inside the open modal, Escape closes it, and focus returns to the opener (`public/js/ui.js`, `public/js/main.js`). Figure 6 shows the three widths.

![1280 px: filters beside a three-column grid.](evidence/ui/screenshots/layout-1280.png)  
1280 px: filters beside a three-column grid.

![700 px: navigation under the logo.](evidence/ui/screenshots/layout-700.png)  
700 px: navigation under the logo.

![390 px: the borrow form fits.](evidence/ui/screenshots/layout-390.png)  
390 px: the borrow form fits.

*Figure 6: Responsive layout. No sideways overflow is visible at any width. The 390 px picture shows the open form only.*

The keyboard-only check was done by hand by Louai Shible in Chrome on 22 December 2026 (Table 3).

| Step | Result reported |
|---|---|
| 1. Tab order | Sensible order: navigation, filters, search, category, availability, then the item buttons. |
| 2. Open the form with Enter | Reached *Request item* with Tab and opened the form with Enter. |
| 3. Focus stays in the open form | Tab does not leave the form while it is open (Figure 7). |
| 4. Fill and submit by keyboard | Dates and contact details filled in and sent without the mouse; the confirmation appeared. |
| 5. Escape | Escape closed the form. Whether focus went back to the opening button was not reported. |
| 6. Staff approval by keyboard | Reached *Approve* with Tab, pressed Enter, and the request became Approved. |

*Table 3: Keyboard-only check ([`docs/evidence/ui/manual-checks.md`](evidence/ui/manual-checks.md)).*

![Open borrow form with the focus outline on its last control.](evidence/ui/screenshots/keyboard-focus-trap.png)  
Open borrow form with the focus outline on its last control.

*Figure 7: Open borrow form with the focus outline on its last control.*

### 4.4 Quality: tests and regression checks

Nineteen automated tests (`test/app.test.js`, Node.js test runner with Supertest and an in-memory database) cover positive, negative and business-rule cases for all three journeys, booking conflicts, privacy (students see only their own requests), persistence across a restart, and configuration. The latest run, on 22 December 2026 at commit `146b395` (Node.js v22.24.0, Linux), passed 19 of 19 ([`docs/evidence/quality/test-run.txt`](evidence/quality/test-run.txt)). The full suite is the regression check: it was re-run on every code commit on `main` ([`docs/evidence/quality/regression-runs.md`](evidence/quality/regression-runs.md)), which shows two changes that broke a test and the commits that fixed them. The test list is in [`docs/testing-evidence.md`](testing-evidence.md).

### 4.5 Security: threats, controls and verification

| Threat | Control | Verified by |
|---|---|---|
| Student changes a status or the inventory | Server role checks (`requireRole`) on every write route | Tests 8, 9, 13; recorded 401 and 403 with the row unchanged |
| Cross-site request forgery | Per-session token in the `x-csrf-token` header | Test 13: a write without it is rejected |
| Stolen or guessed passwords | bcrypt hashes; 20 sign-in attempts per 15 minutes | Configured in `src/app.js`; no dedicated test |
| SQL injection | Parameterized statements only | Code review |
| Session theft | HttpOnly, SameSite=Lax cookies, Secure in production; expired sessions pruned | Test 17 (pruning) |
| Default secrets in production | Server refuses to start without a session secret; demo accounts only in development | Tests 15, 16 |
| Students seeing others' data | Own requests only; item details without student details | Tests 2, 3 |

*Table 4: Security controls ([`docs/evidence/security/README.md`](evidence/security/README.md)). Test numbers as in [`docs/testing-evidence.md`](testing-evidence.md).*

No secrets are committed: `.env` is ignored, and `.env.example` holds empty placeholders.

### 4.6 Diagnosis with insufficient initial evidence

**The case.** When the catalogue seed gained an item named *Lab Coat* (commit `f46003b`), the item-condition test started to fail: `POST /api/items` answered 500 where the test expected 201. The regression record shows the same single failure on that commit and the three after it (`05f29a7`, `8a91a62`, `5a4bcf5`).

**Why the first evidence was not enough.** A 500 says only that the server or the database failed, not which, and the latest commits had changed only the front end. The failing assertion alone could not identify the root cause.

**Further evidence needed, and what it showed.** (1) Which commit first fails: the re-run on every commit shows the suite passing at `702b19b` and failing from `f46003b`, so the cause is that commit’s seed change. (2) The server’s error for that request and the database state: the test inserts an item with the same name as the new seed item, and the `UNIQUE` constraint on `items.name` rejects it, which the server reports as 500. Renaming the seed to *Lab Coat (Size M)* in `34000b4` brought the suite back to 19/19.

**General procedure.** When a defect’s cause is unclear we collect, before any fix: exact reproduction steps and the role used; expected versus actual behaviour with the HTTP status and response body; whether it is deterministic and on which data; server logs and the affected database rows; and whether the automated suite also fails. A 4xx with a validation message points to input or a business rule, a 401/403 to session or role handling, a 5xx to server or database code, and a correct API response with a wrong screen to client state or rendering. Only then do we write a regression test, fix the cause and re-run the full suite.

### 4.7 Limitations and open defects

- The application runs locally only; there is no hosting, no notifications and no university sign-in (all outside the agreed scope).

- SQLite with one server process suits one campus office, not several servers sharing a database. Node.js reports `node:sqlite` as experimental.

- Password hashing and the sign-in rate limit are configured but have no dedicated automated test.

- Five of the fourteen screenshots show only part of their step; the recorded run covers the rest. Whether focus returns to the opening button after Escape was not reported in the keyboard check.

- **Open defect:** the invalid-transition message reads “A approved request cannot be changed to returned.” The article is wrong for statuses that start with a vowel. Next action: choose the article from the status and re-record the evidence.

### 4.8 Reproducing the results

Tested setup: Node.js 22.5 or later (recorded runs used v22.24.0 on Linux).

```bash
npm install
cp .env.example .env
npm start            # open http://localhost:3000
npm test             # 19 tests, in-memory database, no external services
node scripts/record-evidence.mjs   # re-records the HTTP/database evidence
```

Demo accounts are created only in development mode and are listed in the README. The final version is the Git tag `v1.0-final`; its commit hash is recorded in `SUBMISSION.md`.

## 5. Conclusion

BorrowBox delivers the three required journeys as one working system: the browser sends a request, the server checks the role and validates the input, the result is stored in SQLite and survives a restart, and the interface shows the stored state. The evidence goes beyond status codes: the recorded run checks the stored rows, the tests cover the business rules and the security controls, and the regression record shows the suite catching real breaks. The project gives a campus a simple, traceable way to lend small items without double-booking them.

## 6. Future Work

- Email or in-app notifications when a request is approved, rejected or due back.

- Sign-in with the university account instead of separate passwords.

- Barcode or QR scanning at pickup and return.

- An Arabic interface alongside English.

- Hosting behind HTTPS, with a database suited to several servers.

- Tests for the rate limit and for focus returning after Escape.

## 7. Challenges and Solutions

- **Two requests for the same item and dates at once.** Solved by running the overlap check and the insert in one transaction, and by rechecking availability when staff approve.

- **Dates that pass.** Fixed test dates would fail once they were in the past, so the tests build their dates from the day they run.

- **A wording change broke a test** (`877e047`). The server was right; the test still expected the old message. The assertion was updated in `30c5a19`.

- **A seed item clashed with a test item** (`f46003b`). Found through the regression record and fixed in `34000b4`, as described in the diagnosis case.

- **Keeping the screen in step with the filters.** The search and filter selections were moved into the state object, and the catalogue is queried from that state (`05f29a7`, `8a91a62`, `5a4bcf5`).

- **Keyboard users could tab out of the open form.** A focus trap keeps Tab inside the modal and Escape closes it (`ade0a0d`).

- **Older database files.** New columns (item condition, contact details) are added when missing, so an older file is upgraded on start (test 18).

## 8. Recommendations

- Start with one lab or one service desk and a small catalogue, then add items as staff get used to the approval flow.

- Before real use, set `NODE_ENV=production`, a strong `BORROWBOX_SESSION_SECRET` and the staff account variables in `.env`; the server refuses to start without the secret.

- Run it behind an HTTPS reverse proxy with `TRUST_PROXY=1` so session cookies are sent only over HTTPS.

- Back up the SQLite file regularly; it holds all items, requests and accounts.

- Keep the three-day limit for high-demand items such as chargers, and review it with staff after the first term.

## 9. Individual Contributions

The work was divided between the two members as follows.

| Member | Contribution |
|---|---|
| Omar Shibl (231147), back end and data | `src/app.js`: the whole API, including the items and requests endpoints.<br>`src/db.js`: the SQLite database, its tables, and booking and overlap handling.<br>`src/validation.js`: validation of dates, the three-day limit and overlap prevention.<br>Security: sign-in, the student and staff roles, CSRF protection and password hashing. |
| Ahmed Walid (220953), front end and user experience | `public/index.html` and `public/styles.css`: the interface design and the responsive layout at 1280, 700 and 390 px.<br>`public/js/catalog.js`: the catalogue and filtering (J1).<br>`public/js/dashboard.js`: the student's requests and the staff console (J3).<br>`public/js/forms.js`: the borrowing form (J2), its error messages, the focus trap and keyboard support. |
| Shared | Tests (19): Omar wrote the API, business-rule and security tests; Ahmed wrote the J1, J2 and J3 journey tests from the user's side.<br>Documentation: Omar wrote the back-end and diagnosis sections of the report; Ahmed wrote the interface section and the screenshots.<br>Demo: Omar explains J2 and the business rules; Ahmed explains J1 and J3. |

*Table 5: Individual contributions. The demo script ([`docs/demo-script.md`](demo-script.md)) and the slides show who presents each part.*
