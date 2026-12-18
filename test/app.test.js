const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { afterEach, beforeEach, test } = require('node:test');
const { DatabaseSync } = require('node:sqlite');
const request = require('supertest');
const { createApp } = require('../src/app');
const { SqliteSessionStore, initializeDatabase } = require('../src/db');
const { todayString } = require('../src/validation');

// Dates relative to today, so the tests do not expire.
function day(offset) {
  const date = new Date(`${todayString()}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

let db;
let app;

beforeEach(() => {
  db = new DatabaseSync(':memory:');
  app = createApp({ db, sessionSecret: 'test-secret-with-more-than-thirty-two-characters', seedDemoUsers: true });
});

afterEach(() => {
  db.close();
});

async function csrf(agent) {
  const response = await agent.get('/api/auth/csrf').expect(200);
  return response.body.token;
}

async function login(agent, email, password) {
  const token = await csrf(agent);
  const response = await agent.post('/api/auth/login')
    .set('X-CSRF-Token', token)
    .send({ email, password })
    .expect(200);
  return response.body;
}

async function register(agent, name, email) {
  const token = await csrf(agent);
  const response = await agent.post('/api/auth/register')
    .set('X-CSRF-Token', token)
    .send({ name, email, password: 'StudentPassword!42' })
    .expect(201);
  return response.body;
}

function submitRequest(agent, token, itemId, pickupDate, returnDate, contact = '+20 100 123 4567') {
  return agent.post('/api/requests')
    .set('X-CSRF-Token', token)
    .send({ itemId, pickupDate, returnDate, contact });
}

test('J1: students can discover items using search, category, and availability filters', async () => {
  const { body } = await request(app).get('/api/items').expect(200);
  assert.ok(body.items.length >= 5);
  assert.ok(body.categories.includes('Electronics'));

  const search = await request(app).get('/api/items?q=calculator').expect(200);
  assert.equal(search.body.items.length, 1);
  assert.equal(search.body.items[0].name, 'Scientific Calculator');

  const category = await request(app).get('/api/items?category=Electronics').expect(200);
  assert.ok(category.body.items.length >= 1);
  assert.ok(category.body.items.every((item) => item.category === 'Electronics'));

  const available = await request(app).get('/api/items?availability=available').expect(200);
  assert.ok(available.body.items.every((item) => item.available));
});

test('J2: students create validated, persistent pending requests and only see their own', async () => {
  const student = request.agent(app);
  const account = await register(student, 'Casey Student', 'casey@example.edu');
  let token = account.csrfToken;
  const itemId = (await request(app).get('/api/items').expect(200)).body.items[0].id;

  const tooLong = await submitRequest(student, token, itemId, day(10), day(14));
  assert.equal(tooLong.status, 400);
  assert.match(tooLong.body.error.message, /3 days/);

  const reversed = await submitRequest(student, token, itemId, day(12), day(11));
  assert.equal(reversed.status, 400);
  assert.match(reversed.body.error.message, /before the pickup date/);

  const created = await submitRequest(student, token, itemId, day(10), day(11)).expect(201);
  assert.equal(created.body.request.status, 'pending');
  assert.equal(created.body.request.studentId, account.user.id);
  assert.equal(created.body.request.pickupDate, day(10));

  const otherStudent = request.agent(app);
  await register(otherStudent, 'Morgan Student', 'morgan@example.edu');
  const ownRequests = await student.get('/api/requests').expect(200);
  const otherRequests = await otherStudent.get('/api/requests').expect(200);
  assert.equal(ownRequests.body.requests.length, 1);
  assert.equal(otherRequests.body.requests.length, 0);
});

test('submitted requests survive a database restart', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'borrowbox-test-'));
  const filename = path.join(directory, 'borrowbox.sqlite');
  const persistentDb = new DatabaseSync(filename);
  const persistentApp = createApp({
    db: persistentDb,
    sessionSecret: 'persistent-test-secret',
    seedDemoUsers: true,
    bootstrapStaffEmail: 'staff@example.edu',
    bootstrapStaffPassword: 'StaffPassword!42'
  });
  try {
    const student = request.agent(persistentApp);
    const account = await register(student, 'Riley Student', 'riley@example.edu');
    const response = await student.post('/api/requests')
      .set('X-CSRF-Token', account.csrfToken)
      .send({ itemId: 1, pickupDate: day(10), returnDate: day(11), contact: 'riley@example.edu' })
      .expect(201);
    persistentDb.close();

    const reopened = new DatabaseSync(filename);
    try {
      const saved = reopened.prepare('SELECT status, pickup_date FROM requests WHERE id = ?')
        .get(response.body.request.id);
      assert.equal(saved.status, 'pending');
      assert.equal(saved.pickup_date, day(10));
    } finally {
      reopened.close();
    }
  } finally {
    if (persistentDb.isOpen) persistentDb.close();
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('J3: staff approve, reject, pick up, and return requests; students cannot change status', async () => {
  const student = request.agent(app);
  const account = await register(student, 'Jamie Student', 'jamie@example.edu');
  const itemId = (await request(app).get('/api/items').expect(200)).body.items[0].id;
  const created = await submitRequest(student, account.csrfToken, itemId, day(20), day(22)).expect(201);
  const requestId = created.body.request.id;

  const studentChange = await student.patch(`/api/requests/${requestId}`)
    .set('X-CSRF-Token', account.csrfToken)
    .send({ status: 'approved' });
  assert.equal(studentChange.status, 403);

  const staff = request.agent(app);
  let { csrfToken } = await login(staff, 'staff@borrowbox.edu', 'BorrowBoxStaff!26');
  const approved = await staff.patch(`/api/requests/${requestId}`)
    .set('X-CSRF-Token', csrfToken).send({ status: 'approved' }).expect(200);
  assert.equal(approved.body.request.status, 'approved');

  const pickedUp = await staff.patch(`/api/requests/${requestId}`)
    .set('X-CSRF-Token', csrfToken).send({ status: 'picked_up' }).expect(200);
  assert.equal(pickedUp.body.request.status, 'picked_up');

  const returned = await staff.patch(`/api/requests/${requestId}`)
    .set('X-CSRF-Token', csrfToken).send({ status: 'returned', staffNote: 'Returned in good condition.' }).expect(200);
  assert.equal(returned.body.request.status, 'returned');
  assert.equal(returned.body.request.staffNote, 'Returned in good condition.');

  const toReject = await submitRequest(student, account.csrfToken, itemId, day(23), day(24)).expect(201);
  const rejected = await staff.patch(`/api/requests/${toReject.body.request.id}`)
    .set('X-CSRF-Token', csrfToken).send({ status: 'rejected' }).expect(200);
  assert.equal(rejected.body.request.status, 'rejected');
  const invalidTransition = await staff.patch(`/api/requests/${toReject.body.request.id}`)
    .set('X-CSRF-Token', csrfToken).send({ status: 'approved' });
  assert.equal(invalidTransition.status, 409);

  const studentRequestList = await student.get('/api/requests').expect(200);
  assert.equal(studentRequestList.body.requests.find((item) => item.id === requestId).status, 'returned');
  assert.equal(studentRequestList.body.requests.find((item) => item.id === toReject.body.request.id).status, 'rejected');

  const inventory = await staff.get('/api/staff/items').expect(200);
  assert.ok(inventory.body.items.length >= 5);
  const forbiddenInventory = await student.get('/api/staff/items');
  assert.equal(forbiddenInventory.status, 403);
});

test('approved and active bookings cannot overlap; pending requests are rechecked on approval', async () => {
  const firstStudent = request.agent(app);
  const firstAccount = await register(firstStudent, 'Alex Student', 'alex@example.edu');
  const secondStudent = request.agent(app);
  const secondAccount = await register(secondStudent, 'Sam Student', 'sam@example.edu');
  const itemId = (await request(app).get('/api/items').expect(200)).body.items[0].id;

  const first = await submitRequest(firstStudent, firstAccount.csrfToken, itemId, day(30), day(31)).expect(201);
  const second = await submitRequest(secondStudent, secondAccount.csrfToken, itemId, day(31), day(33)).expect(201);
  const staff = request.agent(app);
  const { csrfToken } = await login(staff, 'staff@borrowbox.edu', 'BorrowBoxStaff!26');

  await staff.patch(`/api/requests/${first.body.request.id}`)
    .set('X-CSRF-Token', csrfToken).send({ status: 'approved' }).expect(200);
  const conflict = await staff.patch(`/api/requests/${second.body.request.id}`)
    .set('X-CSRF-Token', csrfToken).send({ status: 'approved' });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.error.code, 'BOOKING_CONFLICT');

  const newConflict = await submitRequest(secondStudent, secondAccount.csrfToken, itemId, day(31), day(32));
  assert.equal(newConflict.status, 409);
});

test('staff can add inventory; unauthenticated writes and requests without CSRF are rejected', async () => {
  const staff = request.agent(app);
  const { csrfToken: staffToken } = await login(staff, 'staff@borrowbox.edu', 'BorrowBoxStaff!26');
  const student = request.agent(app);
  const studentAccount = await register(student, 'Morgan Visitor', 'morgan-visitor@example.edu');
  const forbidden = await student.post('/api/items')
    .set('X-CSRF-Token', studentAccount.csrfToken)
    .send({
    name: 'New Adapter', category: 'Electronics', description: 'A new adapter.', location: 'Library'
  });
  assert.equal(forbidden.status, 403);

  const guest = request.agent(app);
  const guestToken = await csrf(guest);
  const unauthenticated = await guest.post('/api/requests')
    .set('X-CSRF-Token', guestToken)
    .send({ itemId: 1, pickupDate: day(10), returnDate: day(11), contact: 'riley@example.edu' });
  assert.equal(unauthenticated.status, 401);

  const missingCsrf = await request(app).post('/api/items')
    .send({ name: 'Unsafe', category: 'Electronics', description: 'Unsafe write.', location: 'Library' });
  assert.equal(missingCsrf.status, 403);

  const created = await staff.post('/api/items')
    .set('X-CSRF-Token', staffToken)
    .send({ name: 'USB Hub', category: 'Electronics', description: 'A powered USB hub.', location: 'Media Lab' })
    .expect(201);
  assert.equal(created.body.item.name, 'USB Hub');
});

test('production requires a custom session secret and provisions only the configured staff account', () => {
  const previousEnvironment = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  const withoutSecret = new DatabaseSync(':memory:');
  const productionDb = new DatabaseSync(':memory:');
  try {
    assert.throws(() => createApp({ db: withoutSecret }), /BORROWBOX_SESSION_SECRET/);
    createApp({
      db: productionDb,
      sessionSecret: 'production-test-secret-that-is-not-the-development-secret',
      bootstrapStaffEmail: 'administrator@example.edu',
      bootstrapStaffPassword: 'ProductionStaffPassword!42',
      bootstrapStaffName: 'Campus Administrator'
    });
    const users = productionDb.prepare('SELECT email, role FROM users').all();
    assert.deepEqual(users.map(({ email, role }) => [email, role]), [['administrator@example.edu', 'staff']]);
  } finally {
    withoutSecret.close();
    productionDb.close();
    if (previousEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment;
  }
});

test('past pickup dates are rejected and same-day returns are allowed', async () => {
  const student = request.agent(app);
  const account = await register(student, 'Pat Student', 'pat@example.edu');
  const [first, second] = (await request(app).get('/api/items').expect(200)).body.items;
  const itemId = first.id;

  const past = await submitRequest(student, account.csrfToken, itemId, day(-1), day(1));
  assert.equal(past.status, 400);
  assert.match(past.body.error.message, /past/);

  const sameDay = await submitRequest(student, account.csrfToken, itemId, day(2), day(2)).expect(201);
  assert.equal(sameDay.body.request.returnDate, sameDay.body.request.pickupDate);

  await submitRequest(student, account.csrfToken, second.id, day(0), day(3)).expect(201);
});

test('a student cannot send the same overlapping request twice, but other students can', async () => {
  const student = request.agent(app);
  const account = await register(student, 'Drew Student', 'drew@example.edu');
  const other = request.agent(app);
  const otherAccount = await register(other, 'Quinn Student', 'quinn@example.edu');
  const itemId = (await request(app).get('/api/items').expect(200)).body.items[0].id;

  await submitRequest(student, account.csrfToken, itemId, day(5), day(7)).expect(201);
  const duplicate = await submitRequest(student, account.csrfToken, itemId, day(6), day(8));
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.error.code, 'DUPLICATE_REQUEST');

  await submitRequest(other, otherAccount.csrfToken, itemId, day(6), day(8)).expect(201);
  await submitRequest(student, account.csrfToken, itemId, day(9), day(10)).expect(201);
});

test('availability counts approved loans for today, and on-loan items can be requested for later dates', async () => {
  const student = request.agent(app);
  const account = await register(student, 'Robin Student', 'robin@example.edu');
  const later = request.agent(app);
  const laterAccount = await register(later, 'Sky Student', 'sky@example.edu');
  const staff = request.agent(app);
  const { csrfToken } = await login(staff, 'staff@borrowbox.edu', 'BorrowBoxStaff!26');
  const itemId = (await request(app).get('/api/items').expect(200)).body.items[0].id;
  const isAvailable = async () => (await request(app).get('/api/items').expect(200)).body.items
    .find((item) => item.id === itemId).available;

  const future = await submitRequest(student, account.csrfToken, itemId, day(10), day(11)).expect(201);
  await staff.patch(`/api/requests/${future.body.request.id}`)
    .set('X-CSRF-Token', csrfToken).send({ status: 'approved' }).expect(200);
  assert.equal(await isAvailable(), true);

  const current = await submitRequest(student, account.csrfToken, itemId, day(0), day(1)).expect(201);
  await staff.patch(`/api/requests/${current.body.request.id}`)
    .set('X-CSRF-Token', csrfToken).send({ status: 'approved' }).expect(200);
  assert.equal(await isAvailable(), false);
  const availableOnly = await request(app).get('/api/items?availability=available').expect(200);
  assert.ok(!availableOnly.body.items.some((item) => item.id === itemId));

  await submitRequest(later, laterAccount.csrfToken, itemId, day(4), day(6)).expect(201);
});

test('removing an item rejects its pending requests and is refused while a loan is approved', async () => {
  const student = request.agent(app);
  const account = await register(student, 'Lee Student', 'lee@example.edu');
  const staff = request.agent(app);
  const { csrfToken } = await login(staff, 'staff@borrowbox.edu', 'BorrowBoxStaff!26');
  const items = (await request(app).get('/api/items').expect(200)).body.items;
  const [busyItem, quietItem] = [items[0].id, items[1].id];

  const approved = await submitRequest(student, account.csrfToken, busyItem, day(3), day(4)).expect(201);
  await staff.patch(`/api/requests/${approved.body.request.id}`)
    .set('X-CSRF-Token', csrfToken).send({ status: 'approved' }).expect(200);
  const refused = await staff.delete(`/api/items/${busyItem}`).set('X-CSRF-Token', csrfToken);
  assert.equal(refused.status, 409);
  assert.equal(refused.body.error.code, 'ITEM_HAS_ACTIVE_LOANS');
  const refusedPatch = await staff.patch(`/api/items/${busyItem}`).set('X-CSRF-Token', csrfToken).send({ active: false });
  assert.equal(refusedPatch.status, 409);

  const pending = await submitRequest(student, account.csrfToken, quietItem, day(3), day(4)).expect(201);
  await staff.delete(`/api/items/${quietItem}`).set('X-CSRF-Token', csrfToken).expect(204);
  const list = await student.get('/api/requests').expect(200);
  const closed = list.body.requests.find((item) => item.id === pending.body.request.id);
  assert.equal(closed.status, 'rejected');
  assert.match(closed.staffNote, /removed from the catalog/);
});

test('demo accounts and the built-in session secret are only used in development', () => {
  const previousEnvironment = process.env.NODE_ENV;
  delete process.env.NODE_ENV;
  const unsetDb = new DatabaseSync(':memory:');
  const developmentDb = new DatabaseSync(':memory:');
  try {
    assert.throws(() => createApp({ db: unsetDb }), /BORROWBOX_SESSION_SECRET/);
    createApp({ db: unsetDb, sessionSecret: 'a-real-secret-for-an-unset-environment' });
    assert.equal(unsetDb.prepare('SELECT COUNT(*) AS count FROM users').get().count, 0);

    process.env.NODE_ENV = 'development';
    createApp({ db: developmentDb });
    assert.ok(developmentDb.prepare("SELECT id FROM users WHERE email = 'staff@borrowbox.edu'").get());
  } finally {
    unsetDb.close();
    developmentDb.close();
    if (previousEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment;
  }
});

test('expired sessions are pruned and TRUST_PROXY is applied', () => {
  db.prepare('INSERT INTO sessions (sid, sess, expires) VALUES (?, ?, ?)').run('old', '{}', Date.now() - 1000);
  db.prepare('INSERT INTO sessions (sid, sess, expires) VALUES (?, ?, ?)').run('fresh', '{}', Date.now() + 60000);
  const store = new SqliteSessionStore(db);
  assert.equal(store.pruneExpired(), 1);
  assert.deepEqual(db.prepare('SELECT sid FROM sessions').all().map(({ sid }) => sid), ['fresh']);

  const proxiedDb = new DatabaseSync(':memory:');
  try {
    const proxied = createApp({ db: proxiedDb, sessionSecret: 'proxy-test-secret-value', trustProxy: '1' });
    assert.equal(proxied.get('trust proxy'), 1);
  } finally {
    proxiedDb.close();
  }
});

test('J1: ?available=true filters, items show condition, and item details list booked dates only', async () => {
  const student = request.agent(app);
  const account = await register(student, 'Ari Student', 'ari@example.edu');
  const staff = request.agent(app);
  const { csrfToken } = await login(staff, 'staff@borrowbox.edu', 'BorrowBoxStaff!26');
  const items = (await request(app).get('/api/items').expect(200)).body.items;
  assert.ok(items.every((item) => ['New', 'Good', 'Fair', 'Worn'].includes(item.condition)));
  const itemId = items[0].id;

  const booked = await submitRequest(student, account.csrfToken, itemId, day(0), day(1)).expect(201);
  await staff.patch(`/api/requests/${booked.body.request.id}`)
    .set('X-CSRF-Token', csrfToken).send({ status: 'approved' }).expect(200);
  await submitRequest(student, account.csrfToken, itemId, day(5), day(6)).expect(201);

  const available = await request(app).get('/api/items?available=true').expect(200);
  assert.ok(available.body.items.length > 0);
  assert.ok(!available.body.items.some((item) => item.id === itemId));

  const details = await request(app).get(`/api/items/${itemId}`).expect(200);
  assert.equal(details.body.item.available, false);
  assert.deepEqual(details.body.bookings, [{ pickupDate: day(0), returnDate: day(1), status: 'approved' }]);
  assert.ok(!JSON.stringify(details.body).includes('ari@example.edu'));
  await request(app).get('/api/items/9999').expect(404);
});

test('J2: contact details are required, saved, and shown to staff with the request ID', async () => {
  const student = request.agent(app);
  const account = await register(student, 'Kai Student', 'kai@example.edu');
  const itemId = (await request(app).get('/api/items').expect(200)).body.items[0].id;

  const missing = await submitRequest(student, account.csrfToken, itemId, day(3), day(4), '');
  assert.equal(missing.status, 400);
  const invalid = await submitRequest(student, account.csrfToken, itemId, day(3), day(4), 'call me');
  assert.equal(invalid.status, 400);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM requests').get().count, 0);

  const created = await submitRequest(student, account.csrfToken, itemId, day(3), day(4), 'kai@example.edu').expect(201);
  assert.ok(Number.isInteger(created.body.request.id));
  assert.equal(created.body.request.contact, 'kai@example.edu');

  const staff = request.agent(app);
  await login(staff, 'staff@borrowbox.edu', 'BorrowBoxStaff!26');
  const list = await staff.get('/api/requests').expect(200);
  assert.equal(list.body.requests.find((item) => item.id === created.body.request.id).contact, 'kai@example.edu');
});

test('J3: PATCH /api/requests/:id answers 200 for staff, 403 for students and 401 without login; staff can filter by status', async () => {
  const student = request.agent(app);
  const account = await register(student, 'Noor Student', 'noor@example.edu');
  const items = (await request(app).get('/api/items').expect(200)).body.items;
  const first = await submitRequest(student, account.csrfToken, items[0].id, day(2), day(3)).expect(201);
  await submitRequest(student, account.csrfToken, items[1].id, day(2), day(3)).expect(201);

  const guest = request.agent(app);
  const guestToken = await csrf(guest);
  const noLogin = await guest.patch(`/api/requests/${first.body.request.id}`)
    .set('X-CSRF-Token', guestToken).send({ status: 'approved' });
  assert.equal(noLogin.status, 401);
  const asStudent = await student.patch(`/api/requests/${first.body.request.id}`)
    .set('X-CSRF-Token', account.csrfToken).send({ status: 'approved' });
  assert.equal(asStudent.status, 403);

  const staff = request.agent(app);
  const { csrfToken } = await login(staff, 'staff@borrowbox.edu', 'BorrowBoxStaff!26');
  await staff.patch(`/api/requests/${first.body.request.id}`)
    .set('X-CSRF-Token', csrfToken).send({ status: 'approved' }).expect(200);

  const pending = await staff.get('/api/requests?status=pending').expect(200);
  assert.equal(pending.body.requests.length, 1);
  assert.ok(pending.body.requests.every((item) => item.status === 'pending'));
  const approved = await staff.get('/api/requests?status=approved').expect(200);
  assert.deepEqual(approved.body.requests.map((item) => item.id), [first.body.request.id]);
  await staff.get('/api/requests?status=lost').expect(400);
});

test('staff set an item condition, and invalid conditions are rejected', async () => {
  const staff = request.agent(app);
  const { csrfToken } = await login(staff, 'staff@borrowbox.edu', 'BorrowBoxStaff!26');
  const created = await staff.post('/api/items').set('X-CSRF-Token', csrfToken)
    .send({ name: 'Lab Coat', category: 'Lab equipment', description: 'A size M lab coat.', location: 'Chemistry Lab', condition: 'Fair' })
    .expect(201);
  assert.equal(created.body.item.condition, 'Fair');
  const updated = await staff.patch(`/api/items/${created.body.item.id}`).set('X-CSRF-Token', csrfToken)
    .send({ condition: 'Worn' }).expect(200);
  assert.equal(updated.body.item.condition, 'Worn');
  const invalid = await staff.post('/api/items').set('X-CSRF-Token', csrfToken)
    .send({ name: 'Umbrella', category: 'Other', description: 'A large umbrella.', location: 'Student Hub', condition: 'Broken' });
  assert.equal(invalid.status, 400);
});

test('an older database file is upgraded with the condition and contact columns', () => {
  const oldDb = new DatabaseSync(':memory:');
  try {
    oldDb.exec(`
      CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, category TEXT NOT NULL,
        description TEXT NOT NULL, location TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
      CREATE TABLE requests (id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL, item_id INTEGER NOT NULL,
        pickup_date TEXT NOT NULL, return_date TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
        staff_note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')));
      INSERT INTO items (name, category, description, location) VALUES ('Old Item', 'Other', 'From v1.', 'Desk');
    `);
    initializeDatabase(oldDb, { seedDemoUsers: false });
    assert.equal(oldDb.prepare("SELECT item_condition FROM items WHERE name = 'Old Item'").get().item_condition, 'Good');
    assert.ok(oldDb.prepare('PRAGMA table_info(requests)').all().some(({ name }) => name === 'contact'));
  } finally {
    oldDb.close();
  }
});

test('the front end is served as ES modules', async () => {
  const page = await request(app).get('/').expect(200);
  assert.match(page.text, /<script type="module" src="\/js\/main.js"><\/script>/);
  const entry = await request(app).get('/js/main.js').expect(200);
  assert.match(entry.headers['content-type'], /javascript/);
  for (const name of ['api', 'catalog', 'config', 'dashboard', 'forms', 'state', 'ui', 'utils']) {
    await request(app).get(`/js/${name}.js`).expect(200);
  }
});
