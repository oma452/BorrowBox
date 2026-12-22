// Records real HTTP and SQLite evidence for the three journeys (J1, J2, J3)
// and a stop/restart persistence check. It starts the real server
// (src/server.js) on a fresh temporary database in development mode, so the
// demo accounts and seed catalogue exist, and writes what it saw to
// docs/evidence/http/api-and-database.md.
//
// Usage: node scripts/record-evidence.mjs [output-file]
// Requires Node.js 22.5+ and `npm install`. Nothing outside the temporary
// database is changed.

import { spawn, execSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

const require = createRequire(import.meta.url);
const { todayString } = require('../src/validation.js');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outFile = path.resolve(root, process.argv[2] || 'docs/evidence/http/api-and-database.md');
const port = Number(process.env.EVIDENCE_PORT) || 3917;
const base = `http://localhost:${port}`;
const tmp = mkdtempSync(path.join(tmpdir(), 'borrowbox-evidence-'));
const dbFile = path.join(tmp, 'borrowbox.sqlite');

const STUDENT = { email: 'student@borrowbox.edu', password: 'BorrowBoxStudent!26' };
const STAFF = { email: 'staff@borrowbox.edu', password: 'BorrowBoxStaff!26' };

const lines = [];
const out = (text = '') => lines.push(text);
const json = (value) => JSON.stringify(value, null, 2);

function addDays(date, days) {
  const d = new Date(`${date}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// ---------- server control ----------
let server;
function startServer() {
  return new Promise((resolve, reject) => {
    server = spawn(process.execPath, ['src/server.js'], {
      cwd: root,
      env: { ...process.env, NODE_ENV: 'development', PORT: String(port), BORROWBOX_DB: dbFile, NODE_NO_WARNINGS: '1' },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let log = '';
    const timer = setTimeout(() => reject(new Error(`Server did not start:\n${log}`)), 15000);
    const onData = (chunk) => {
      log += chunk;
      if (log.includes('BorrowBox is running')) {
        clearTimeout(timer);
        resolve({ pid: server.pid, log: log.split('\n').find((line) => line.includes('BorrowBox is running')).trim() });
      }
    };
    server.stdout.on('data', onData);
    server.stderr.on('data', (chunk) => { log += chunk; });
    server.on('exit', (code) => { clearTimeout(timer); if (!log.includes('running')) reject(new Error(`Server exited ${code}:\n${log}`)); });
  });
}
function stopServer() {
  return new Promise((resolve) => {
    const pid = server.pid;
    server.once('exit', (code, signal) => resolve({ pid, code, signal }));
    server.kill('SIGTERM');
  });
}

// ---------- HTTP client with its own cookie jar ----------
class Client {
  constructor(label) { this.label = label; this.cookie = ''; this.csrf = ''; }
  async call(method, url, body, { record = true, note } = {}) {
    const headers = { Accept: 'application/json' };
    if (this.cookie) headers.Cookie = this.cookie;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (this.csrf && !['GET', 'HEAD'].includes(method)) headers['X-CSRF-Token'] = this.csrf;
    const res = await fetch(base + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) this.cookie = setCookie.split(';')[0];
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (data && typeof data === 'object' && (data.csrfToken || data.token)) this.csrf = data.csrfToken || data.token;
    if (record) {
      out(`**${note || `${method} ${url}`}** (as ${this.label})`);
      out('');
      out('```http');
      out(`${method} ${url}`);
      if (body !== undefined) out(json(body));
      out('```');
      out('');
      out('```http');
      out(`HTTP ${res.status} ${res.statusText}`);
      if (data !== null) out(typeof data === 'string' ? data : json(data));
      out('```');
      out('');
    }
    return { status: res.status, data };
  }
  async login({ email, password }) {
    await this.call('GET', '/api/auth/csrf', undefined, { record: false });
    const res = await this.call('POST', '/api/auth/login', { email, password }, { record: false });
    if (res.status !== 200) throw new Error(`Login failed for ${email}: ${res.status}`);
    return res.data.user;
  }
}

// ---------- database reads (read-only) ----------
function dbQuery(sql, ...params) {
  const db = new DatabaseSync(dbFile, { readOnly: true });
  try { return db.prepare(sql).all(...params); } finally { db.close(); }
}
function recordQuery(title, sql, ...params) {
  const rows = dbQuery(sql, ...params);
  out(`**Database: ${title}**`);
  out('');
  out('```sql');
  out(sql.replace(/\s+/g, ' ').trim() + (params.length ? `  -- params: ${JSON.stringify(params)}` : ''));
  out('```');
  out('');
  out('```text');
  out(rows.length ? json(rows) : '(no rows)');
  out('```');
  out('');
  return rows;
}
const REQUEST_ROW = 'SELECT id, student_id, item_id, pickup_date, return_date, contact, status, staff_note, created_at, updated_at FROM requests WHERE id = ?';

const checks = [];
function expect(label, actual, expected) {
  const ok = actual === expected;
  checks.push({ label, ok, actual, expected });
  return ok;
}

async function main() {
  const commit = execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim();
  const dirty = execSync('git status --porcelain -- src public', { cwd: root }).toString().trim() !== '';
  const today = todayString();
  const recordedAt = new Date();

  out('# BorrowBox — Recorded API and database evidence');
  out('');
  out('This file is generated by `node scripts/record-evidence.mjs`. Everything below');
  out('is the real output of that run: the script started the real server');
  out('(`src/server.js`, development mode, fresh SQLite file), sent the HTTP');
  out('requests shown, read the database rows directly with `node:sqlite`, and');
  out('stopped and restarted the server. Nothing here was typed by hand.');
  out('');
  out(`- Recorded: ${recordedAt.toISOString()} (server "today" = ${today})`);
  out(`- Commit: \`${commit}\`${dirty ? ' (with uncommitted changes in src/ or public/)' : ''} on \`main\``);
  out(`- Node.js: ${process.version}, platform ${process.platform}`);
  out(`- Database: fresh temporary file, seeded catalogue and demo accounts`);
  out('- Login passwords are the public demo passwords from the README; session cookies are not shown.');
  out('');

  const first = await startServer();
  out(`Server start 1 (pid ${first.pid}): \`${first.log}\``);
  out('');

  // ---------------- J1 ----------------
  out('## J1 — Browse, search and filter');
  out('');
  const guest = new Client('guest, not signed in');
  const all = await guest.call('GET', '/api/items', undefined, { note: 'All active items' });
  expect('J1 GET /api/items returns 200', all.status, 200);
  const category = all.data.items.find((i) => i.category === 'Electronics')?.category || all.data.categories[0];
  const filtered = await guest.call('GET', `/api/items?category=${encodeURIComponent(category)}&available=true`, undefined,
    { note: 'Category + availability filter (the request named in the proposal)' });
  expect('J1 filtered GET returns 200', filtered.status, 200);
  expect('J1 filter returns only that category', filtered.data.items.every((i) => i.category === category && i.available), true);
  recordQuery(`the same records in the items table (category = ${category}, active)`,
    'SELECT id, name, category, item_condition, location, active FROM items WHERE category = ? AND active = 1 ORDER BY name', category);
  const empty = await guest.call('GET', '/api/items?q=no-such-item-xyz', undefined, { note: 'Search with no matches (the UI shows its empty-state message)' });
  expect('J1 no-match search returns empty list', empty.data.items.length, 0);

  const item = filtered.data.items[0];
  const itemDetails = await guest.call('GET', `/api/items/${item.id}`, undefined, { note: 'Item details before any booking' });
  expect('J1 item details 200', itemDetails.status, 200);

  // ---------------- J2 ----------------
  out('## J2 — Submit a borrow request (server-side validation)');
  out('');
  const student = new Client('student@borrowbox.edu, student');
  await student.login(STUDENT);
  const countBefore = dbQuery('SELECT COUNT(*) AS n FROM requests')[0].n;
  recordQuery('request rows before submitting', 'SELECT COUNT(*) AS requests FROM requests');

  const invalids = [
    ['Return date before pickup', { itemId: item.id, pickupDate: addDays(today, 2), returnDate: addDays(today, 1), contact: '01012345678' }],
    ['Loan longer than 3 days', { itemId: item.id, pickupDate: today, returnDate: addDays(today, 4), contact: '01012345678' }],
    ['Pickup date in the past', { itemId: item.id, pickupDate: addDays(today, -1), returnDate: today, contact: '01012345678' }],
    ['Missing contact details', { itemId: item.id, pickupDate: today, returnDate: addDays(today, 1), contact: '' }],
    ['Item that does not exist', { itemId: 99999, pickupDate: today, returnDate: addDays(today, 1), contact: '01012345678' }]
  ];
  for (const [label, body] of invalids) {
    const res = await student.call('POST', '/api/requests', body, { note: `Invalid: ${label}` });
    expect(`J2 invalid (${label}) is rejected with 4xx`, res.status >= 400 && res.status < 500, true);
  }
  const countAfterInvalid = dbQuery('SELECT COUNT(*) AS n FROM requests')[0].n;
  recordQuery('request rows after the invalid attempts (no row was created)', 'SELECT COUNT(*) AS requests FROM requests');
  expect('J2 invalid input saves nothing', countAfterInvalid, countBefore);

  const validBody = { itemId: item.id, pickupDate: today, returnDate: addDays(today, 2), contact: '01012345678' };
  const created = await student.call('POST', '/api/requests', validBody, { note: 'Valid request' });
  expect('J2 valid request returns 201', created.status, 201);
  const requestId = created.data.request.id;
  recordQuery(`the new row (request ${requestId}) with status pending`, REQUEST_ROW, requestId);
  expect('J2 stored status is pending', dbQuery(REQUEST_ROW, requestId)[0]?.status, 'pending');

  const duplicate = await student.call('POST', '/api/requests', validBody, { note: 'Same student sends the same overlapping request again' });
  expect('J2 duplicate overlapping request returns 409', duplicate.status, 409);

  // ---------------- restart ----------------
  out('## Persistence — stop and restart the server');
  out('');
  const stopped = await stopServer();
  out(`Server stopped: pid ${stopped.pid} exited (code ${stopped.code}, signal ${stopped.signal}) after SIGTERM.`);
  out('');
  let reachable = true;
  try { await fetch(`${base}/api/items`); } catch { reachable = false; }
  out(`Request to ${base}/api/items while stopped: ${reachable ? 'answered (unexpected)' : 'connection refused (server is down)'}.`);
  out('');
  expect('Server is down after stop', reachable, false);
  const second = await startServer();
  out(`Server start 2 (pid ${second.pid}, same database file): \`${second.log}\``);
  out('');
  const studentAgain = new Client('student@borrowbox.edu, new session after restart');
  await studentAgain.login(STUDENT);
  const mine = await studentAgain.call('GET', '/api/requests', undefined, { note: "Student's own requests after the restart" });
  expect('Request survives restart (API)', mine.data.requests.some((r) => r.id === requestId && r.status === 'pending'), true);
  recordQuery(`request ${requestId} after the restart`, REQUEST_ROW, requestId);

  // ---------------- J3 ----------------
  out('## J3 — Staff review and status changes');
  out('');
  const anon = new Client('no login');
  await anon.call('GET', '/api/auth/csrf', undefined, { record: false });
  const r401 = await anon.call('PATCH', `/api/requests/${requestId}`, { status: 'approved' }, { note: 'Approve without signing in' });
  expect('J3 PATCH without login returns 401', r401.status, 401);
  const r403 = await studentAgain.call('PATCH', `/api/requests/${requestId}`, { status: 'approved' }, { note: 'Student tries to approve their own request' });
  expect('J3 PATCH as student returns 403', r403.status, 403);
  recordQuery(`request ${requestId} is unchanged after the 401 and 403 attempts`, REQUEST_ROW, requestId);

  const staff = new Client('staff@borrowbox.edu, staff');
  await staff.login(STAFF);
  const pending = await staff.call('GET', '/api/requests?status=pending', undefined, { note: 'Staff filters the request list by Pending' });
  expect('J3 staff pending filter includes the request', pending.data.requests.some((r) => r.id === requestId), true);

  const availBefore = await guest.call('GET', `/api/items/${item.id}`, undefined, { note: `Item ${item.id} availability before approval` });
  recordQuery(`BEFORE approval: request ${requestId}`, REQUEST_ROW, requestId);
  const approved = await staff.call('PATCH', `/api/requests/${requestId}`, { status: 'approved', staffNote: 'Pick up from the front desk.' }, { note: 'Staff approves' });
  expect('J3 staff approve returns 200', approved.status, 200);
  recordQuery(`AFTER approval: request ${requestId}`, REQUEST_ROW, requestId);
  const availAfter = await guest.call('GET', `/api/items/${item.id}`, undefined, { note: `Item ${item.id} availability after approval (approved loan starts today)` });
  expect('J3 item available before approval', availBefore.data.item.available, true);
  expect('J3 item unavailable after approval', availAfter.data.item.available, false);

  const other = new Client('second student, registered for this check');
  await other.call('GET', '/api/auth/csrf', undefined, { record: false });
  const reg = await other.call('POST', '/api/auth/register',
    { name: 'Evidence Student', email: 'evidence.student@borrowbox.edu', password: 'EvidenceStudent!26' }, { record: false });
  if (reg.status !== 201) throw new Error(`Register failed: ${reg.status} ${JSON.stringify(reg.data)}`);
  const conflict = await other.call('POST', '/api/requests',
    { itemId: item.id, pickupDate: addDays(today, 1), returnDate: addDays(today, 2), contact: 'evidence.student@borrowbox.edu' },
    { note: 'Another student requests dates that overlap the approved booking' });
  expect('J2 overlap with approved booking returns 409', conflict.status, 409);

  const invalidTransition = await staff.call('PATCH', `/api/requests/${requestId}`, { status: 'returned' }, { note: 'Invalid transition: Approved straight to Returned (skipping Picked up)' });
  expect('J3 invalid transition returns 409', invalidTransition.status, 409);
  recordQuery(`request ${requestId} is still approved after the invalid transition`, REQUEST_ROW, requestId);

  const picked = await staff.call('PATCH', `/api/requests/${requestId}`, { status: 'picked_up' }, { note: 'Staff marks Picked up' });
  expect('J3 picked up returns 200', picked.status, 200);
  const returned = await staff.call('PATCH', `/api/requests/${requestId}`, { status: 'returned' }, { note: 'Staff marks Returned' });
  expect('J3 returned returns 200', returned.status, 200);
  recordQuery(`AFTER return: request ${requestId}`, REQUEST_ROW, requestId);
  const availReturned = await guest.call('GET', `/api/items/${item.id}`, undefined, { note: `Item ${item.id} availability after return` });
  expect('J3 item available again after return', availReturned.data.item.available, true);
  const studentView = await studentAgain.call('GET', '/api/requests', undefined, { note: "The student's own list shows the final status" });
  expect("J3 student's list shows returned", studentView.data.requests.find((r) => r.id === requestId)?.status, 'returned');

  await stopServer();

  out('## Summary of checks in this run');
  out('');
  out('| Check | Expected | Actual | Result |');
  out('|---|---|---|---|');
  for (const c of checks) out(`| ${c.label} | ${c.expected} | ${c.actual} | ${c.ok ? 'PASS' : 'FAIL'} |`);
  out('');
  const failed = checks.filter((c) => !c.ok).length;
  out(`**${checks.length - failed} of ${checks.length} checks passed${failed ? `, ${failed} failed` : ''}.**`);
  out('');

  mkdirSync(path.dirname(outFile), { recursive: true });
  writeFileSync(outFile, lines.join('\n'));
  console.log(`Wrote ${path.relative(root, outFile)}: ${checks.length - failed}/${checks.length} checks passed.`);
  if (failed) process.exitCode = 1;
}

main()
  .catch(async (error) => {
    console.error(error);
    process.exitCode = 1;
    if (server && server.exitCode === null) server.kill('SIGTERM');
  })
  .finally(() => rmSync(tmp, { recursive: true, force: true }));
