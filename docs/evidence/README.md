# BorrowBox evidence

The evidence is grouped by kind, as the final submission checklist asks.

| Folder | What it holds |
|---|---|
| [`ui/`](ui/) | Browser screenshots of the three journeys, the layouts at 1280, 700 and 390 px, and the keyboard-only check ([`ui/manual-checks.md`](ui/manual-checks.md)). |
| [`http/`](http/) | The recorded run of the real server: every HTTP request and response for J1, J2 and J3, with the database rows before and after, and the stop/restart check ([`http/api-and-database.md`](http/api-and-database.md), 28 of 28 checks passed). |
| [`validation/`](validation/) | The server-side validation and business rules, with the test and the recorded response that checks each one. |
| [`quality/`](quality/) | The automated test run (19/19), the regression record on every code commit, and pointers to the accessibility and compatibility checks. |
| [`security/`](security/) | The threats considered, the controls that address them, and the tests and recorded responses that verify them. |

To re-record the HTTP and database evidence: `node scripts/record-evidence.mjs`
(writes `http/api-and-database.md`). To re-run the tests: `npm test`.
