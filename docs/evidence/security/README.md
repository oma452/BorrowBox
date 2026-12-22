# BorrowBox — Security evidence

Test numbers are as listed in [`../../testing-evidence.md`](../../testing-evidence.md).
"Recorded" refers to the run in
[`../http/api-and-database.md`](../http/api-and-database.md).

| Threat | Control (in `src/app.js` unless stated) | Verified by |
|---|---|---|
| A student changes a request status or edits inventory | Role checks on the server (`requireRole`), not only in the interface | Tests 8, 9, 13; recorded: `PATCH /api/requests/:id` answered 401 without login and 403 for a student, row unchanged |
| Cross-site request forgery | A per-session CSRF token sent in the `x-csrf-token` header on every write | Test 13: a write without the token is rejected |
| Stolen or guessed passwords | bcrypt password hashes; rate limit of 20 sign-in or registration attempts per 15 minutes; the same hash comparison runs for unknown accounts | Test 15 (production provisions only the configured staff account); hashing and the limiter are configured in `src/app.js` and have no dedicated test |
| SQL injection | Parameterized SQL statements throughout (`src/app.js`, `src/db.js`) | Code review of the queries |
| Session theft | HttpOnly, SameSite=Lax session cookies, Secure in production; sessions stored in SQLite and pruned when expired | Test 17 (expired sessions are pruned); the cookie flags are configured in `src/app.js` |
| Default secrets or demo accounts in production | The server refuses to start outside development without `BORROWBOX_SESSION_SECRET`; demo accounts are created only in development | Tests 15 and 16 |
| Oversized request bodies, unsafe headers | JSON body limit of 20 kB; `helmet` security headers | Configuration in `src/app.js` |
| Students seeing other students' data | A student's request list is filtered to their own requests; item details list booked dates without student details | Tests 2 and 3 |

No secrets are committed: `.env` is ignored, `.env.example` holds placeholders,
and the demo passwords in the README work only in development mode.
