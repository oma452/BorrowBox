# BorrowBox

BorrowBox is a campus micro-lending service for students and staff. Students
can find and request small items such as chargers, calculators, HDMI adapters,
and lab kits. Staff approve requests and track each loan.

## Team

| Name | ID | University email | GitHub |
|---|---:|---|---|
| Omar Shibl (team leader) | 231147 | omar.mohamed190@msa.edu.eg | oma452 |
| Ahmed Walid | 220953 | ahmed.walid5@msa.edu.eg | ahmedwalid00 |

## Features

- Browse, search, and filter real inventory by category and current availability.
- Register and sign in as a student; student passwords are hashed with bcrypt.
- Submit borrowing requests stored in SQLite and track their status.
- Staff-only dashboard to review, approve, reject, pick up, and return loans.
- Staff can add inventory and deactivate/reactivate items.
- Server-enforced role authorization, CSRF protection, HttpOnly/SameSite session cookies
  (Secure in production),
  parameterized SQL, and request validation.
- Responsive vanilla HTML, CSS, and JavaScript frontend.

## User journeys

### J1 Browse

Students can search for an item and filter by category and availability. The
server reads active inventory and returns matching items from SQLite.

### J2 Submit

Students submit a borrowing request with pickup and return dates. The server
validates both dates, enforces the three-day maximum, checks for conflicts with
approved or active bookings, and saves valid requests with **Pending** status.
Requests remain stored across server restarts.

### J3 Staff review

Staff can view all requests and change statuses through the supported flow:
**Pending** → **Approved** → **Picked up** → **Returned**, or **Pending** →
**Rejected**. The server rejects invalid transitions and overlapping approvals.
Students can only retrieve their own requests and cannot change statuses.

## Requirements

- Node.js 22.5 or later (uses the built-in `node:sqlite` module)
- npm

## Install and run

```sh
npm install
cp .env.example .env
npm start
```

Open [http://localhost:3000](http://localhost:3000). The app creates
`data/borrowbox.sqlite` on first run and seeds a starter catalog plus local
demo accounts. The default local session secret is for development only; set
a unique `BORROWBOX_SESSION_SECRET` before deploying.

### Demo accounts

| Role | Email | Password |
|---|---|---|
| Student | `student@borrowbox.edu` | `BorrowBoxStudent!26` |
| Staff | `staff@borrowbox.edu` | `BorrowBoxStaff!26` |

These demo users are created only outside production. In production, set
`NODE_ENV=production` and configure `BOOTSTRAP_STAFF_EMAIL` and
`BOOTSTRAP_STAFF_PASSWORD` (optionally `BOOTSTRAP_STAFF_NAME`) to provision an
initial staff account. Student registration remains available.

## Configuration

Copy `.env.example` to `.env` for local configuration:

| Variable | Purpose | Default |
|---|---|---|
| `PORT` | HTTP port | `3000` |
| `BORROWBOX_DB` | SQLite database file | `./data/borrowbox.sqlite` |
| `BORROWBOX_SESSION_SECRET` | Session signing secret | Local development value |
| `NODE_ENV` | Runtime environment | `development` |
| `BOOTSTRAP_STAFF_EMAIL` | Optional initial staff email | unset |
| `BOOTSTRAP_STAFF_PASSWORD` | Optional initial staff password | unset |
| `BOOTSTRAP_STAFF_NAME` | Optional initial staff display name | `BorrowBox Administrator` |

For production, use a unique secret (for example, generate one with
`node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`),
set `NODE_ENV=production`, and serve the app over HTTPS.

## Tests

```sh
npm test
```

The Node.js built-in test runner exercises catalog search/filtering, student
registration and request validation, database persistence across reopen,
student request privacy, booking conflicts, staff status transitions, inventory
permissions, and CSRF enforcement.

## Project documentation

The project scope and role rules are documented in [`docs/scope.md`](docs/scope.md).
Payments, notifications, university login, barcode scanning, and cloud hosting
remain out of scope.
