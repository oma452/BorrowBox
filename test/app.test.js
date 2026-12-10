const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { afterEach, beforeEach, test } = require('node:test');
const { DatabaseSync } = require('node:sqlite');
const request = require('supertest');
const { createApp } = require('../src/app');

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

function submitRequest(agent, token, itemId, pickupDate, returnDate) {
  return agent.post('/api/requests')
    .set('X-CSRF-Token', token)
    .send({ itemId, pickupDate, returnDate });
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

  const tooLong = await submitRequest(student, token, itemId, '2027-01-01', '2027-01-05');
  assert.equal(tooLong.status, 400);
  assert.match(tooLong.body.error.message, /3 days/);

  const reversed = await submitRequest(student, token, itemId, '2027-01-03', '2027-01-02');
  assert.equal(reversed.status, 400);
  assert.match(reversed.body.error.message, /before pickup/);

  const created = await submitRequest(student, token, itemId, '2027-01-01', '2027-01-01').expect(201);
  assert.equal(created.body.request.status, 'pending');
  assert.equal(created.body.request.studentId, account.user.id);
  assert.equal(created.body.request.pickupDate, '2027-01-01');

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
      .send({ itemId: 1, pickupDate: '2027-01-01', returnDate: '2027-01-02' })
      .expect(201);
    persistentDb.close();

    const reopened = new DatabaseSync(filename);
    try {
      const saved = reopened.prepare('SELECT status, pickup_date FROM requests WHERE id = ?')
        .get(response.body.request.id);
      assert.equal(saved.status, 'pending');
      assert.equal(saved.pickup_date, '2027-01-01');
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
  const created = await submitRequest(student, account.csrfToken, itemId, '2027-02-01', '2027-02-03').expect(201);
  const requestId = created.body.request.id;

  const studentChange = await student.patch(`/api/requests/${requestId}/status`)
    .set('X-CSRF-Token', account.csrfToken)
    .send({ status: 'approved' });
  assert.equal(studentChange.status, 403);

  const staff = request.agent(app);
  let { csrfToken } = await login(staff, 'staff@borrowbox.edu', 'BorrowBoxStaff!26');
  const approved = await staff.patch(`/api/requests/${requestId}/status`)
    .set('X-CSRF-Token', csrfToken).send({ status: 'approved' }).expect(200);
  assert.equal(approved.body.request.status, 'approved');

  const pickedUp = await staff.patch(`/api/requests/${requestId}/status`)
    .set('X-CSRF-Token', csrfToken).send({ status: 'picked_up' }).expect(200);
  assert.equal(pickedUp.body.request.status, 'picked_up');

  const returned = await staff.patch(`/api/requests/${requestId}/status`)
    .set('X-CSRF-Token', csrfToken).send({ status: 'returned', staffNote: 'Returned in good condition.' }).expect(200);
  assert.equal(returned.body.request.status, 'returned');
  assert.equal(returned.body.request.staffNote, 'Returned in good condition.');

  const toReject = await submitRequest(student, account.csrfToken, itemId, '2027-02-04', '2027-02-04').expect(201);
  const rejected = await staff.patch(`/api/requests/${toReject.body.request.id}/status`)
    .set('X-CSRF-Token', csrfToken).send({ status: 'rejected' }).expect(200);
  assert.equal(rejected.body.request.status, 'rejected');
  const invalidTransition = await staff.patch(`/api/requests/${toReject.body.request.id}/status`)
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

  const first = await submitRequest(firstStudent, firstAccount.csrfToken, itemId, '2027-03-01', '2027-03-02').expect(201);
  const second = await submitRequest(secondStudent, secondAccount.csrfToken, itemId, '2027-03-02', '2027-03-04').expect(201);
  const staff = request.agent(app);
  const { csrfToken } = await login(staff, 'staff@borrowbox.edu', 'BorrowBoxStaff!26');

  await staff.patch(`/api/requests/${first.body.request.id}/status`)
    .set('X-CSRF-Token', csrfToken).send({ status: 'approved' }).expect(200);
  const conflict = await staff.patch(`/api/requests/${second.body.request.id}/status`)
    .set('X-CSRF-Token', csrfToken).send({ status: 'approved' });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.error.code, 'BOOKING_CONFLICT');

  const newConflict = await submitRequest(secondStudent, secondAccount.csrfToken, itemId, '2027-03-02', '2027-03-03');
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
    .send({ itemId: 1, pickupDate: '2027-01-01', returnDate: '2027-01-01' });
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
