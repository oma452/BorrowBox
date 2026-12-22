# BorrowBox — Testing Evidence

Course: CSE362c / CSE5531
Project: BorrowBox — campus micro-lending service
Repository: https://github.com/oma452/BorrowBox (branch: `main`)
Team: Omar Shibl (team leader, 231147), Ahmed Walid (220953)

## How to run the tests

Requirements: Node.js 22.5 or later, npm.

```sh
npm install
npm test
```

The suite uses the Node.js built-in test runner (`node --test`) with
Supertest against the Express app and an in-memory SQLite database, so it
needs no external services. Test dates are generated relative to today, so
the suite does not expire.

## Result

Latest run: **19 tests passed, 0 failed**, executed on 22 December 2026
against `main` at commit `146b395` (Node.js v22.24.0, Linux), after
`npm ci`. The full output is in
[`evidence/quality/test-run.txt`](evidence/quality/test-run.txt).
The previous run, on 18 December 2026 against commit `34000b4` (Node 24),
also passed 19/19.
An earlier run documented in pull request #2 (11 December 2026, Node 22)
also passed 19/19. A smoke check the same day confirmed the server starts,
the home page returns 200, and `GET /api/items?available=true` returns the
8 seeded items, including the lab coat and umbrella.

## What is covered (19 tests, `test/app.test.js`)

### J1 — Browse / discover
1. Students can discover items using search, category, and availability filters.
2. `?available=true` filters, items show condition, and item details list
   booked dates only (no student details leaked).

### J2 — Submit a borrow request
3. Students create validated, persistent pending requests and only see their own
   (rejects loans over 3 days and return-before-pickup).
4. Submitted requests survive a database restart.
5. Past pickup dates are rejected and same-day returns are allowed.
6. A student cannot send the same overlapping request twice, but other
   students can.
7. Contact details are required, saved, and shown to staff with the request ID.

### J3 — Staff review
8. Staff approve, reject, pick up, and return requests; students cannot
   change status; invalid transitions are rejected.
9. `PATCH /api/requests/:id` answers 200 for staff, 403 for students and 401
   without login; staff can filter requests by status.

### Booking rules and availability
10. Approved and active bookings cannot overlap; pending requests are
    rechecked on approval.
11. Availability counts approved loans for today, and on-loan items can be
    requested for later dates.
12. Removing an item rejects its pending requests and is refused while a
    loan is approved.

### Inventory, security, and configuration
13. Staff can add inventory; unauthenticated writes and requests without
    CSRF are rejected.
14. Staff set an item condition, and invalid conditions are rejected.
15. Production requires a custom session secret and provisions only the
    configured staff account.
16. Demo accounts and the built-in session secret are only used in development.
17. Expired sessions are pruned and TRUST_PROXY is applied.
18. An older database file is upgraded with the condition and contact columns.
19. The front end is served as ES modules.

## Recorded API, database and restart evidence

[`evidence/http/api-and-database.md`](evidence/http/api-and-database.md) is the output
of `node scripts/record-evidence.mjs`, which runs the real server on a fresh
SQLite file and records each HTTP request and response with the database
rows before and after. It covers every item the proposal promised:

- J1: `GET /api/items?category=...&available=true` (200) with the same
  records read from the `items` table, and a search with no matches.
- J2: `POST /api/requests` answered 201 for a valid request and 400, 404 or
  409 for invalid ones, with the row count showing nothing was saved for
  invalid input and the new row stored as `pending`.
- Restart: the server was stopped, was unreachable, and after a restart the
  request was still returned by the API and still in the table.
- J3: `PATCH /api/requests/:id` answered 200 for staff, 403 for a student and
  401 without login; the stored status and the item's availability before
  and after; Approved → Returned rejected with 409.

The run on 22 December 2026 passed 28 of 28 checks.

## Regression checks

[`evidence/quality/regression-runs.md`](evidence/quality/regression-runs.md) records the full
suite re-run on every code commit on `main`, including the two changes that
broke a test and the commits that fixed them.

## Manual checks

- Recorded in PR #2: the server started in development mode, and `/`,
  `/api/items?available=true` and `/api/items/1` answered successfully.
- Browser checks: 14 screenshots provided on 22 December 2026 (each
  journey, layouts at 1280, 700 and 390 px, and the modal focus trap) are in
  [`evidence/ui/screenshots/`](evidence/ui/screenshots/). The record in
  [`evidence/ui/manual-checks.md`](evidence/ui/manual-checks.md) says what each
  shows; four journey pictures show less than their step and point to the
  recorded API run. The keyboard-only check was done by hand in Chrome on
  22 December 2026 and its results are recorded there.

## Diagnosing a defect whose cause is unclear

When a defect is reported but its cause is not clear, we do not guess a fix.
The evidence needed first is: (1) exact reproduction steps and the account
role used; (2) expected versus actual behaviour, with the HTTP status and
response body from the failing request; (3) whether the failure is
deterministic or intermittent, and on which data (item, dates, request
status); (4) server logs around the timestamp and the database state for the
affected rows; and (5) whether the same steps fail in the automated suite
(`npm test`) or only in the browser. That evidence separates the layers: a
4xx with a validation message points to client input or a business rule, a
401/403 points to session or role handling, a 5xx points to server or
database code, and a correct API response with a wrong screen points to
client state or rendering. Only after the failing layer is identified do we
write a regression test that reproduces the defect, fix the cause, and rerun
the full suite to check nothing else broke.
