# BorrowBox demo script

A live demo of about 6.75 minutes. It follows each journey from the browser
to the database and back, then shows a restart check and a 403 security
check.

The presenting split follows the report's Individual Contributions section:
Ahmed Walid presents J1 and J3, the parts of the interface he built, and Omar
Shibl presents J2, the server rules, the security check and the diagnosis
case. Ahmed speaks for about 3 minutes 30 seconds and Omar for about
3 minutes 15 seconds. Both members should be ready to answer questions on
any part.

| Time | Part | Presenter |
|---|---|---|
| 0:00 to 0:30 | Introduction and architecture | Ahmed Walid |
| 0:30 to 1:45 | J1 browse, search and filter | Ahmed Walid |
| 1:45 to 3:15 | J2 submit a request, with server validation | Omar Shibl |
| 3:15 to 3:45 | Restart check | Omar Shibl |
| 3:45 to 4:45 | J3 staff review, pickup and return | Ahmed Walid |
| 4:45 to 5:15 | 403 security check | Omar Shibl |
| 5:15 to 6:00 | Responsive layout and keyboard use | Ahmed Walid |
| 6:00 to 6:45 | Diagnosis case and close | Omar Shibl |

## Before the demo

1. Run `npm install`, and copy `.env.example` to `.env` if you haven't
   already. It sets `NODE_ENV=development`, which creates the demo accounts.
2. Start from an empty database so the request is number 1: stop the server
   and rename or delete `data/borrowbox.sqlite`.
3. Start the server with `npm start` in a terminal you can show.
4. Open `http://localhost:3000` in Chrome in two windows: a normal window for
   the student and an Incognito window for staff, so each keeps its own
   session.
   - Student: `student@borrowbox.edu` / `BorrowBoxStudent!26`
   - Staff: `staff@borrowbox.edu` / `BorrowBoxStaff!26`
5. In the student window, open DevTools (F12) on the Network tab, with
   **Fetch/XHR** selected.
6. Keep a second terminal open in the project folder for the database view:

   ```bash
   node scripts/show-requests.mjs
   ```

   It prints the rows of the `requests` table and changes nothing.

## 0:00 Introduction (Ahmed)

> BorrowBox lets students borrow small campus items, like chargers and lab
> kits, for up to three days, and lets staff approve and track each loan.
> The browser uses plain JavaScript modules, the server is an Express REST
> API, and the data is in a SQLite file, so it survives a restart.

Show the architecture slide while saying this.

## 0:30 J1 browse, search and filter (Ahmed)

1. In the student window, tick **Electronics** and **Available now**.
2. In the Network tab, click the request `items?category=Electronics&available=true`.
   Show the 200 status and the JSON response with the matching items.
3. Say what happened on the way:

   > The change event updates the filters in the state object in
   > `state.js`. `catalog.js` builds the query from that state, the server
   > runs one SQL query on the `items` table, and the cards are rendered
   > again from the JSON it returns.

4. Type a search with no matches, for example `telescope`. Show the
   empty-state message.

## 1:45 J2 submit a request (Omar)

1. Sign in as the student if you haven't. Choose **USB-C Charger** and
   press **Request item**.
2. Keep pickup as tomorrow and set return to the day after. Press
   **Send borrowing request**.
3. Show the confirmation, then in the Network tab the `POST requests` call:
   status 201 and the stored request with status `pending`.
4. In the second terminal, run `node scripts/show-requests.mjs`. Show
   row 1 with status `pending`.
5. Show that the server checks the rules itself, not only the browser. In
   the DevTools **Console**, paste:

   ```js
   const { token } = await (await fetch('/api/auth/csrf')).json();
   const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
   const r = await fetch('/api/requests', { method: 'POST',
     headers: { 'Content-Type': 'application/json', 'x-csrf-token': token },
     body: JSON.stringify({ itemId: 2, pickupDate: day(1), returnDate: day(6), contact: 'me@example.com' }) });
   console.log(r.status, await r.json());
   ```

   Expected: `400` with `VALIDATION_ERROR` and "Borrowing periods can be no
   longer than 3 days." Run `node scripts/show-requests.mjs` again: still
   only row 1, so nothing was saved.

   > The browser limits the dates to help the user, but the server checks
   > every rule again in `src/validation.js` and `src/app.js` before
   > anything is stored. The overlap check and the insert run in one
   > transaction.

## 3:15 Restart check (Omar)

1. In the server terminal, press Ctrl+C. Refresh the student window: the
   page can't load while the server is down.
2. Run `npm start` again and refresh. Open **My requests**: request 1 is
   still there, because it is in the SQLite file.

## 3:45 J3 staff review, pickup and return (Ahmed)

1. In the staff window, sign in as staff and open the **Staff console**.
   Filter by **Pending**. Press **Approve** on request 1.
2. Run `node scripts/show-requests.mjs`: request 1 is now `approved`.
3. In the student window, open **My requests**: request 1 shows Approved.

   > `dashboard.js` draws the staff console and its buttons. A press sends
   > the new status through `api.js` with the CSRF token, the server checks
   > that the change is allowed, and both views are rendered again from the
   > stored row.

4. Back in the staff window, press **Mark picked up**, then **Mark returned**,
   and show the status change each time. Going from Approved straight to
   Returned is refused with 409, as the recorded evidence shows.

## 4:45 403 security check (Omar)

A student must not be able to change a status. In the student window's
Console, paste:

```js
const { token: t } = await (await fetch('/api/auth/csrf')).json();
const res = await fetch('/api/requests/1', { method: 'PATCH',
  headers: { 'Content-Type': 'application/json', 'x-csrf-token': t },
  body: JSON.stringify({ status: 'rejected' }) });
console.log(res.status, await res.json());
```

Expected: `403` with `FORBIDDEN`. Run `node scripts/show-requests.mjs`:
request 1 is still `returned`.

> Hiding the button is not the protection. `requireRole` on the route
> answers 401 without a session and 403 for the wrong role, and every write
> also needs the CSRF token.

## 5:15 Responsive layout and keyboard (Ahmed)

1. In DevTools, turn on the device toolbar and show widths of 1280, 700 and
   390 pixels. The layout changes at 1000, 700 and 390 pixels, with no
   sideways scrolling.
2. Close DevTools. With the keyboard only: Tab to **Request item**, press
   Enter, Tab through the form and show that focus stays inside it, then
   press Escape to close it.

## 6:00 Diagnosis case and close (Omar)

> When the catalogue gained a Lab Coat item, one test started failing with
> a 500. A 500 alone doesn't tell you whether the server or the database
> failed, so we needed more evidence. The re-run on every commit showed the
> first failing commit, and the database showed the cause: the test added
> an item with the same name, and the unique constraint on `items.name`
> rejected it. Renaming the seed item fixed it, and the suite went back to
> 19 of 19.

Close with: 19 automated tests pass, the recorded run passed 28 of 28
checks, and the evidence is in `docs/evidence/`.

## If something goes wrong

- **Request is not number 1:** the database was not empty. Use the number
  shown in **My requests** in the Console snippets.
- **The 403 snippet answers 401:** the student window is signed out. Sign in
  again and repeat.
- **The demo accounts are missing:** `.env` does not set
  `NODE_ENV=development`.
