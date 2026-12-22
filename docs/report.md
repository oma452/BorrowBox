# BorrowBox — Project Report

Course: CSE362c / CSE5531. Team: Omar Shibl (team leader, 231147),
Ahmed Walid (220953). Repository: https://github.com/oma452/BorrowBox
(branch `main`).

A LaTeX version of this report, with the screenshots as figures, is in
[`report.tex`](report.tex) and compiled to [`report.pdf`](report.pdf).

Each section below matches one marking criterion and points to the code
that implements it and to the evidence for it.

| Criterion | Marks | Implementation | Evidence |
|---|---:|---|---|
| Working application | 2.0 | `src/app.js`, `src/db.js`, `src/validation.js` | [`evidence/api-and-database.md`](evidence/api-and-database.md), tests 1–12 in `testing-evidence.md` |
| Interface and client behaviour | 1.0 | `public/index.html`, `public/styles.css`, `public/js/` | [`evidence/manual-checks.md`](evidence/manual-checks.md), 14 screenshots in [`evidence/screenshots/`](evidence/screenshots/) |
| Testing, security and diagnosis | 2.0 | `test/app.test.js`, security code in `src/app.js` | [`testing-evidence.md`](testing-evidence.md), [`evidence/regression-runs.md`](evidence/regression-runs.md) |
| Reproducibility and report | 1.0 | README, `.env.example`, `scripts/record-evidence.mjs` | this report, the tested setup below |

## Working application (2.0)

Three journeys are implemented and documented in the README.

- **J1 browse:** search and filter inventory by category and availability
  (`GET /api/items?category=...&available=true`, `GET /api/items/:id`).
- **J2 submit:** a borrowing request with server-side validation: pickup not
  in the past, return not before pickup, maximum 3 days, contact details
  required, item must exist, and no overlap with an approved or active
  booking or with the same student's open request
  (`src/validation.js`, `POST /api/requests` in `src/app.js`). The check and
  the insert run in one transaction.
- **J3 staff review:** Pending → Approved → Picked up → Returned, or
  Pending → Rejected (`ALLOWED_TRANSITIONS` and `PATCH /api/requests/:id` in
  `src/app.js`). Only staff may change a status; invalid transitions and
  overlapping approvals are rejected.
- **Persistence:** SQLite file on disk (`src/db.js`).

Evidence, recorded from a real run of the server
([`evidence/api-and-database.md`](evidence/api-and-database.md)):

- J1: the filtered `GET` request and its 200 JSON response, the same records
  read from the `items` table, and an empty result for a search with no
  matches.
- J2: five invalid submissions answered 400 or 404 with an error message
  and no row created (row count before and after); the valid submission
  answered 201 and its stored row with status `pending`; a duplicate answered
  409; another student's overlapping request answered 409.
- Restart: the server was stopped with SIGTERM, a request while it was down
  was refused, and after a restart on the same database file the request was
  still returned by the API and still in the table.
- J3: `PATCH` answered 401 without login and 403 for a student, with the row
  unchanged; the staff Pending filter; the stored row before and after
  approval; the item's availability before and after; an invalid transition
  (Approved → Returned) answered 409 with the row unchanged; Picked up and
  Returned answered 200; the student's own list shows the final status.

All 28 checks in that run passed. Anyone can repeat it with
`node scripts/record-evidence.mjs`.

Screenshots of the same journeys in the browser
([`evidence/screenshots/`](evidence/screenshots/)):
J1 [`j1-filtered`](evidence/screenshots/j1-filtered.png),
[`j1-empty`](evidence/screenshots/j1-empty.png),
[`j1-network`](evidence/screenshots/j1-network.png);
J2 [`j2-form`](evidence/screenshots/j2-form.png),
[`j2-invalid`](evidence/screenshots/j2-invalid.png),
[`j2-confirmation`](evidence/screenshots/j2-confirmation.png),
[`j2-after-restart`](evidence/screenshots/j2-after-restart.png);
J3 [`j3-pending-filter`](evidence/screenshots/j3-pending-filter.png),
[`j3-approved`](evidence/screenshots/j3-approved.png),
[`j3-student-view`](evidence/screenshots/j3-student-view.png).
Where a picture shows less than its step asks, the record in
[`evidence/manual-checks.md`](evidence/manual-checks.md) says so and points
to the recorded run above.

## Interface and client behaviour (1.0)

- Responsive layouts at 1000, 700 and 390 px breakpoints
  (`public/styles.css`).
- Labelled form fields, ARIA labels and live regions (`public/index.html`).
- Keyboard support: focus moves into opened forms, Escape closes the modal,
  Tab and Shift+Tab are kept inside the open modal, and focus returns to the
  opener on close (`public/js/ui.js`, `public/js/main.js`).
- Clear client state: search and filter selections are held in
  `public/js/state.js` and the catalogue is queried from that state; views
  re-render from server responses so the screen matches stored data; an
  empty-state message appears when nothing matches.

Evidence ([`evidence/manual-checks.md`](evidence/manual-checks.md), with a
record of what each picture shows):

- Layout at three widths: [`layout-1280`](evidence/screenshots/layout-1280.png),
  [`layout-700`](evidence/screenshots/layout-700.png),
  [`layout-390`](evidence/screenshots/layout-390.png) (the borrow form at
  phone width).
- Keyboard: [`keyboard-focus-trap`](evidence/screenshots/keyboard-focus-trap.png)
  shows the focus outline on the last control of the open form. The full
  keyboard-only check was done by hand in Chrome on 22 December 2026 (Tab
  order, opening the form with Enter, focus kept inside it, submitting by
  keyboard, Escape closing it, and approving a request as staff); the results
  are in `manual-checks.md`.
- Client state and labelled form: [`j1-filtered`](evidence/screenshots/j1-filtered.png),
  [`j1-empty`](evidence/screenshots/j1-empty.png),
  [`j2-form`](evidence/screenshots/j2-form.png).

## Testing, security and diagnosis (2.0)

- **Tests:** 19 automated tests (`test/app.test.js`) cover positive,
  negative and business-rule cases for all three journeys, booking
  conflicts, privacy (students see only their own requests), and
  configuration. Details in [`testing-evidence.md`](testing-evidence.md).
- **Security controls:** bcrypt password hashing, CSRF protection,
  server-enforced role authorization (401/403), parameterized SQL,
  HttpOnly/SameSite session cookies (Secure in production), rate limiting on
  sign-in and registration, and a required session secret outside
  development. Tests 8, 9, 13 and 15–17 (numbered as in `testing-evidence.md`) check them, and the recorded run shows
  the 401 and 403 responses.
- **Regression checks:** the full suite is run after every change.
  [`evidence/regression-runs.md`](evidence/regression-runs.md) re-runs the
  suite on every code commit on `main` and shows the two regressions it
  exposed and the commits that fixed them.
- **Diagnosis:** what evidence we collect when a defect's cause is unclear,
  and how it points to the failing layer, is in
  [`testing-evidence.md`](testing-evidence.md#diagnosing-a-defect-whose-cause-is-unclear).

## Reproducibility and report (1.0)

Tested setup: Node.js 22.5 or later (recorded runs used Node.js v22.24.0 on
Linux), then:

```sh
npm install
cp .env.example .env
npm start            # open http://localhost:3000
npm test             # 19 tests, in-memory database, no external services
node scripts/record-evidence.mjs   # re-records the API/database evidence
```

Demo accounts are created only in development mode and are listed in the
README. The final version is `main` in the repository above; the commit of
each recorded run is written at the top of its evidence file.
