# BorrowBox — Project Report

Course: CSE362c / CSE5531. Team: Omar Shibl (team leader, 231147),
Ahmed Walid (220953). Repository: https://github.com/oma452/BorrowBox

## Working application

Three journeys are implemented and documented in the README: J1 browse,
search and filter inventory (`GET /api/items`, `GET /api/items/:id`); J2
submit a borrowing request with server-side validation (pickup not in the
past, return not before pickup, maximum 3 days, no overlap with approved or
active bookings or the same student's open request); J3 staff review with
the Pending → Approved → Picked up → Returned flow, or Pending → Rejected,
with invalid transitions rejected by the server. Data persists in SQLite
(`src/db.js`) across restarts; a test reopens the database and checks the
request survives.

## Interface and client behaviour

Responsive layouts at 1000/700/390px breakpoints (`public/styles.css`),
labelled form fields, ARIA labels and live regions (`public/index.html`),
focus moved into opened forms, Escape closes the modal, and Tab focus is
trapped inside the open modal and returned to the opener on close
(`public/js/ui.js`, `public/js/main.js`). Client state lives in
`public/js/state.js`; views re-render from server responses so the screen
reflects stored state.

## Testing, security and diagnosis

19 automated tests (`test/app.test.js`, evidence in
`docs/testing-evidence.md`) cover positive, negative and business-rule
cases for all three journeys, booking conflicts, privacy (students see only
their own requests), and configuration. Security controls: bcrypt password
hashing, CSRF protection, server-enforced role authorization (401/403),
parameterized SQL, HttpOnly/SameSite session cookies (Secure in production),
and a required session secret outside development. The diagnosis procedure
for defects with an unclear cause is documented in
`docs/testing-evidence.md`.

## Reproducibility

Node.js 22.5+, `npm install`, copy `.env.example` to `.env`, `npm start`,
open http://localhost:3000. Demo accounts are created only in development
mode and are listed in the README. `npm test` runs the full suite with an
in-memory database and no external services.
