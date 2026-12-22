# BorrowBox — Validation and business-rule evidence

Every rule below is checked on the server (`src/validation.js` and
`POST /api/requests` / `PATCH /api/requests/:id` in `src/app.js`) before any
data changes. The browser's own date check (see
[`../ui/screenshots/j2-invalid.png`](../ui/screenshots/j2-invalid.png)) is only
a convenience; the server rejects the same input on its own.

Test numbers are as listed in [`../../testing-evidence.md`](../../testing-evidence.md).
"Recorded" refers to the run in
[`../http/api-and-database.md`](../http/api-and-database.md) (commit `146b395`,
22 December 2026).

| Rule | Checked by | Recorded response |
|---|---|---|
| Return date not before pickup date | Test 3 | 400 `VALIDATION_ERROR` "Return date cannot be before the pickup date.", no row saved |
| Loan no longer than 3 days | Test 3 | 400 `VALIDATION_ERROR` "Borrowing periods can be no longer than 3 days.", no row saved |
| Pickup date not in the past (same-day return allowed) | Test 5 | 400 `VALIDATION_ERROR` "Pickup date cannot be in the past.", no row saved |
| Contact details required | Test 7 | 400 `VALIDATION_ERROR` "Enter a phone number or email address so staff can reach you.", no row saved |
| Item must exist and be active | Recorded run | 404 `ITEM_UNAVAILABLE`, no row saved |
| Valid request saved as Pending | Tests 3, 4 | 201, stored row with status `pending` |
| Same student cannot send the same overlapping request twice | Test 6 | 409 `DUPLICATE_REQUEST` |
| No overlap with an approved or active booking; approval rechecks pending requests | Test 10 | 409 `BOOKING_CONFLICT` for another student's overlapping request |
| Status changes follow Pending → Approved → Picked up → Returned, or Pending → Rejected | Test 8 | 409 `INVALID_TRANSITION` for Approved → Returned, row unchanged |
| An item with an approved loan cannot be removed; removing an item rejects its pending requests | Test 12 | (tests only) |

The recorded run also counts the rows in `requests` before and after the five
invalid submissions: the count does not change, so a rejected request saves
nothing.
