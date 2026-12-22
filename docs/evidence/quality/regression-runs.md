# BorrowBox — Regression check record

The full automated suite (`npm test`) is the regression check: every fix is
followed by a run of all tests, not only the test for the change. This file
records those runs.

## Re-run of every code commit on `main`

On 22 December 2026 we checked out each commit on `main` that changed the
application or its tests and ran that commit's own suite (`node --test`,
Node.js v22.24.0, Linux, same installed dependencies). This is a re-run made
on that date, not a log kept at the time; the tests build their dates from
the day they run, so the results are the same on any day.

| Commit | Date | Change | Tests | Pass | Fail |
|---|---|---|---:|---:|---:|
| `564d78f` | 2026-12-10 | Build BorrowBox lending application | 7 | 7 | 0 |
| `877e047` | 2026-12-11 | Fix review findings: demo login, dates, duplicates, availability | 13 | 12 | **1** |
| `30c5a19` | 2026-12-11 | Update J2 test for the new return-date message | 13 | 13 | 0 |
| `702b19b` | 2026-12-11 | Match the app to the project proposal | 19 | 19 | 0 |
| `f46003b` | 2026-12-18 | Seed lab coat and umbrella from the project proposal | 19 | 18 | **1** |
| `05f29a7` | 2026-12-18 | Hold catalogue search and filter selections in state | 19 | 18 | **1** |
| `8a91a62` | 2026-12-18 | Query the catalogue from state-held filters | 19 | 18 | **1** |
| `5a4bcf5` | 2026-12-18 | Reset state-held filters when clearing catalogue filters | 19 | 18 | **1** |
| `34000b4` | 2026-12-18 | Name seeded lab coat distinctly from test fixture | 19 | 19 | 0 |
| `ade0a0d` | 2026-12-22 | Add diagnosis procedure, project report, and modal focus trap | 19 | 19 | 0 |
| `146b395` | 2026-12-22 | Add evidence recorder, regression record and report (docs and script only) | 19 | 19 | 0 |

The last row is the run saved in full in [`test-run.txt`](test-run.txt).

## What the re-run shows

The suite fails on two changes, and a later commit fixes each one. This is
the kind of break the full suite is there to catch.

1. **`877e047` → fixed in `30c5a19`.** The fix commit changed the
   return-date error message to "Return date must be after the pickup
   date.", and test 2 (*J2: students create validated, persistent pending
   requests…*) still expected the old wording `/before pickup/`. The server
   behaviour was right (400 and nothing saved); the assertion was updated to
   the new message, and the suite went back to 13/13.
2. **`f46003b` → fixed in `34000b4`.** Seeding a catalogue item named
   "Lab Coat" broke test 17 (*staff set an item condition…*): the test adds
   an item with the same name, and the `UNIQUE` constraint on `items.name`
   made `POST /api/items` answer 500 instead of 201. The three commits in
   between (`05f29a7`, `8a91a62`, `5a4bcf5`) touched only the front end and
   still showed the same single failure. The seed was renamed to
   "Lab Coat (Size M)" and the suite returned to 19/19.

In both cases the failing assertion and the HTTP status (a 400 message in
the first, a 500 in the second) point to the layer at fault, as described in
the diagnosis procedure in
[`../testing-evidence.md`](../../testing-evidence.md#diagnosing-a-defect-whose-cause-is-unclear).
