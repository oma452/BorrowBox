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

- Browse, search, and filter real inventory by category and current availability;
  each item shows its condition, and its details list upcoming booked dates.
- Register and sign in as a student; student passwords are hashed with bcrypt.
- Submit borrowing requests stored in SQLite and track their status.
- Staff-only dashboard to review, approve, reject, pick up, and return loans.
- Staff can add inventory and deactivate/reactivate items.
- Server-enforced role authorization, CSRF protection, HttpOnly/SameSite session cookies
  (Secure in production),
  parameterized SQL, and request validation.
- Responsive vanilla HTML, CSS, and JavaScript frontend, split into ES modules
  under `public/js/`.

## User journeys

### J1 Browse

Students can search for an item and filter by category and availability
(`GET /api/items?available=true`). The server reads active inventory and returns
matching items from SQLite, each with its condition (New, Good, Fair or Worn).
`GET /api/items/:id` returns one item with its upcoming booked dates, without
any student details.

### J2 Submit

Students submit a borrowing request with pickup and return dates and a phone
number or email address staff can use to reach them. The server checks that
pickup is not in the past, that the return date is not before pickup (same-day
loans are allowed), and that the loan is no more than 3 days. It rejects dates that overlap an approved
or active booking, or another open request from the same student for the same
item, and saves valid requests with **Pending** status. The confirmation shows
the request ID.
Requests remain stored across server restarts.

### J3 Staff review

Staff can view all requests, filter them by status (`GET /api/requests?status=pending`),
and change statuses with `PATCH /api/requests/:id` through the supported flow:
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
`data/borrowbox.sqlite` on first run and seeds a starter catalog. Because
`.env.example` sets `NODE_ENV=development`, it also creates the demo accounts
below and allows the built-in development session secret. In any other
environment (including when `NODE_ENV` is not set) the demo accounts are not
created and the app refuses to start without `BORROWBOX_SESSION_SECRET`.

### Demo accounts

| Role | Email | Password |
|---|---|---|
| Student | `student@borrowbox.edu` | `BorrowBoxStudent!26` |
| Staff | `staff@borrowbox.edu` | `BorrowBoxStaff!26` |

These demo users are created only when `NODE_ENV=development`. Their
passwords are public, so never run a shared or deployed copy in development
mode. For a real deployment, set `NODE_ENV=production` and configure `BOOTSTRAP_STAFF_EMAIL` and
`BOOTSTRAP_STAFF_PASSWORD` (optionally `BOOTSTRAP_STAFF_NAME`) to provision an
initial staff account. Student registration remains available.

## Configuration

Copy `.env.example` to `.env` for local configuration:

| Variable | Purpose | Default |
|---|---|---|
| `PORT` | HTTP port | `3000` |
| `BORROWBOX_DB` | SQLite database file | `./data/borrowbox.sqlite` |
| `BORROWBOX_SESSION_SECRET` | Session signing secret | Required unless `NODE_ENV` is `development` or `test` |
| `NODE_ENV` | Runtime environment | unset (`development` in `.env.example`) |
| `TRUST_PROXY` | Express `trust proxy` setting, e.g. `1` behind one HTTPS proxy | unset |
| `BOOTSTRAP_STAFF_EMAIL` | Optional initial staff email | unset |
| `BOOTSTRAP_STAFF_PASSWORD` | Optional initial staff password | unset |
| `BOOTSTRAP_STAFF_NAME` | Optional initial staff display name | `BorrowBox Administrator` |

For production, use a unique secret (for example, generate one with
`node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`),
set `NODE_ENV=production`, and serve the app over HTTPS. If HTTPS is handled
by a reverse proxy, set `TRUST_PROXY=1` so the secure session cookie is sent and
rate limiting applies per client.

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
The project report follows the course template. It is
[`docs/report.pdf`](docs/report.pdf) (compiled from
[`docs/report.tex`](docs/report.tex)), with the same content as a Word file,
[`docs/report.docx`](docs/report.docx), and as Markdown,
[`docs/report.md`](docs/report.md).

- Slides: [`docs/slides.pdf`](docs/slides.pdf) (from [`docs/slides.tex`](docs/slides.tex))
- Live demo script, with who presents each part: [`docs/demo-script.md`](docs/demo-script.md)
- Test results: [`docs/testing-evidence.md`](docs/testing-evidence.md)
- Recorded evidence, in `ui`, `http`, `validation`, `quality` and `security`
  folders: [`docs/evidence/`](docs/evidence/README.md)

To re-record the API and database evidence, run
`node scripts/record-evidence.mjs`. To print the stored requests during a
demo, run `node scripts/show-requests.mjs`.

Payments, notifications, university login, barcode scanning, and cloud hosting
remain out of scope.
