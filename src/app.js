const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');
const path = require('node:path');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const { SqliteSessionStore, initializeDatabase } = require('./db');
const { validateBorrowDates } = require('./validation');

const SESSION_COOKIE = 'borrowbox.sid';
const SESSION_MAX_AGE = 1000 * 60 * 60 * 8;
const DEVELOPMENT_SESSION_SECRET = 'borrowbox-local-development-secret-change-this';
const ACTIVE_BOOKING_STATUSES = ['approved', 'picked_up'];
const ALLOWED_TRANSITIONS = {
  pending: ['approved', 'rejected'],
  approved: ['picked_up'],
  picked_up: ['returned'],
  rejected: [],
  returned: []
};

function createApp({
  db,
  sessionSecret = process.env.BORROWBOX_SESSION_SECRET,
  bootstrapStaffEmail = process.env.BOOTSTRAP_STAFF_EMAIL,
  bootstrapStaffPassword = process.env.BOOTSTRAP_STAFF_PASSWORD,
  bootstrapStaffName = process.env.BOOTSTRAP_STAFF_NAME,
  seedDemoUsers = process.env.NODE_ENV !== 'production'
} = {}) {
  if (!db) throw new Error('A SQLite database connection is required.');
  if ((!sessionSecret || sessionSecret === DEVELOPMENT_SESSION_SECRET) && process.env.NODE_ENV === 'production') {
    throw new Error('BORROWBOX_SESSION_SECRET must be set in production.');
  }
  initializeDatabase(db, { bootstrapStaffEmail, bootstrapStaffPassword, bootstrapStaffName, seedDemoUsers });

  const app = express();
  const sessionStore = new SqliteSessionStore(db);
  const secret = sessionSecret || DEVELOPMENT_SESSION_SECRET;

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(express.json({ limit: '20kb' }));
  app.use(session({
    name: SESSION_COOKIE,
    secret,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: SESSION_MAX_AGE
    }
  }));

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many attempts. Please try again later.' } }
  });

  app.get('/api/auth/csrf', (req, res) => {
    req.session.csrfToken ||= crypto.randomBytes(32).toString('hex');
    res.json({ token: req.session.csrfToken });
  });

  app.use('/api', (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const expected = req.session.csrfToken;
    const provided = req.get('x-csrf-token');
    if (!expected || !provided || !safeEqual(expected, provided)) {
      return sendError(res, 403, 'CSRF_INVALID', 'Your session expired. Refresh the page and try again.');
    }
    next();
  });

  app.get('/api/auth/me', (req, res) => {
    const user = req.session.userId
      ? db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(req.session.userId)
      : null;
    if (!user) req.session.userId = undefined;
    res.json({ user: user || null });
  });

  app.post('/api/auth/register', authLimiter, async (req, res) => {
    const name = cleanText(req.body?.name, 80);
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;
    if (!name || name.length < 2) return sendError(res, 400, 'VALIDATION_ERROR', 'Enter your name (at least 2 characters).');
    if (!isValidEmail(email)) return sendError(res, 400, 'VALIDATION_ERROR', 'Enter a valid email address.');
    if (typeof password !== 'string' || password.length < 10 || Buffer.byteLength(password, 'utf8') > 72) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Password must be at least 10 characters and no more than 72 UTF-8 bytes.');
    }
    if (db.prepare('SELECT id FROM users WHERE email = ? COLLATE NOCASE').get(email)) {
      return sendError(res, 409, 'EMAIL_EXISTS', 'An account with that email already exists.');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    let result;
    try {
      result = db.prepare(`
        INSERT INTO users (name, email, password_hash, role)
        VALUES (?, ?, ?, 'student')
      `).run(name, email, passwordHash);
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return sendError(res, 409, 'EMAIL_EXISTS', 'An account with that email already exists.');
      }
      throw error;
    }
    await regenerateSession(req);
    req.session.userId = Number(result.lastInsertRowid);
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
    res.status(201).json({ user: getUser(db, req.session.userId), csrfToken: req.session.csrfToken });
  });

  app.post('/api/auth/login', authLimiter, async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;
    if (!isValidEmail(email) || typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > 72) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Enter your email and password.');
    }
    const account = db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(email);
    if (!account || !(await bcrypt.compare(password, account.password_hash))) {
      return sendError(res, 401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
    }
    await regenerateSession(req);
    req.session.userId = account.id;
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
    res.json({ user: publicUser(account), csrfToken: req.session.csrfToken });
  });

  app.post('/api/auth/logout', (req, res, next) => {
    req.session.destroy((error) => {
      if (error) return next(error);
      res.clearCookie(SESSION_COOKIE, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production'
      });
      res.status(204).end();
    });
  });

  app.get('/api/items', (req, res) => {
    const search = cleanText(req.query.q, 100) || '';
    const category = cleanText(req.query.category, 60) || '';
    const availableOnly = req.query.availability === 'available';
    const rows = db.prepare(`
      SELECT i.id, i.name, i.category, i.description, i.location, i.active,
        NOT EXISTS (
          SELECT 1 FROM requests r
          WHERE r.item_id = i.id AND r.status = 'picked_up'
        ) AS available
      FROM items i
      WHERE i.active = 1
        AND (? = '' OR i.name LIKE ? ESCAPE '\\' OR i.description LIKE ? ESCAPE '\\' OR i.category LIKE ? ESCAPE '\\')
        AND (? = '' OR i.category = ?)
        AND (? = 0 OR NOT EXISTS (
          SELECT 1 FROM requests r
          WHERE r.item_id = i.id AND r.status = 'picked_up'
        ))
      ORDER BY i.category, i.name
    `).all(search, likePattern(search), likePattern(search), likePattern(search), category, category, availableOnly ? 1 : 0);
    res.json({
      items: rows.map((row) => ({ ...row, active: Boolean(row.active), available: Boolean(row.available) })),
      categories: db.prepare('SELECT DISTINCT category FROM items WHERE active = 1 ORDER BY category').all().map(({ category: value }) => value)
    });
  });

  app.get('/api/staff/items', requireRole(db, 'staff'), (req, res) => {
    const rows = db.prepare(`
      SELECT i.id, i.name, i.category, i.description, i.location, i.active,
        NOT EXISTS (
          SELECT 1 FROM requests r WHERE r.item_id = i.id AND r.status = 'picked_up'
        ) AS available
      FROM items i ORDER BY i.active DESC, i.category, i.name
    `).all();
    res.json({ items: rows.map((row) => ({ ...row, active: Boolean(row.active), available: Boolean(row.available) })) });
  });

  app.post('/api/items', requireRole(db, 'staff'), (req, res) => {
    const item = validateItem(req.body);
    if (item.error) return sendError(res, 400, 'VALIDATION_ERROR', item.error);
    try {
      const result = db.prepare(`
        INSERT INTO items (name, category, description, location)
        VALUES (?, ?, ?, ?)
      `).run(item.name, item.category, item.description, item.location);
      res.status(201).json({ item: getItem(db, Number(result.lastInsertRowid)) });
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return sendError(res, 409, 'ITEM_EXISTS', 'An item with that name already exists.');
      }
      throw error;
    }
  });

  app.patch('/api/items/:id', requireRole(db, 'staff'), (req, res) => {
    const itemId = positiveInteger(req.params.id);
    if (!itemId) return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid item ID.');
    const existing = db.prepare('SELECT * FROM items WHERE id = ?').get(itemId);
    if (!existing) return sendError(res, 404, 'NOT_FOUND', 'Item not found.');
    const fields = {
      name: req.body?.name === undefined ? existing.name : cleanText(req.body.name, 80),
      category: req.body?.category === undefined ? existing.category : cleanText(req.body.category, 60),
      description: req.body?.description === undefined ? existing.description : cleanText(req.body.description, 500),
      location: req.body?.location === undefined ? existing.location : cleanText(req.body.location, 100)
    };
    if (Object.values(fields).some((value) => !value)) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Name, category, description, and location are required.');
    }
    let active = existing.active;
    if (req.body?.active !== undefined) {
      if (typeof req.body.active !== 'boolean') return sendError(res, 400, 'VALIDATION_ERROR', 'Active must be true or false.');
      active = Number(req.body.active);
    }
    try {
      db.prepare(`
        UPDATE items SET name = ?, category = ?, description = ?, location = ?, active = ?,
          updated_at = datetime('now') WHERE id = ?
      `).run(fields.name, fields.category, fields.description, fields.location, active, itemId);
      res.json({ item: getItem(db, itemId) });
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return sendError(res, 409, 'ITEM_EXISTS', 'An item with that name already exists.');
      }
      throw error;
    }
  });

  app.delete('/api/items/:id', requireRole(db, 'staff'), (req, res) => {
    const itemId = positiveInteger(req.params.id);
    if (!itemId) return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid item ID.');
    const result = db.prepare(`
      UPDATE items SET active = 0, updated_at = datetime('now') WHERE id = ?
    `).run(itemId);
    if (!result.changes) return sendError(res, 404, 'NOT_FOUND', 'Item not found.');
    res.status(204).end();
  });

  app.get('/api/requests', requireRole(db), (req, res) => {
    const isStaff = req.user.role === 'staff';
    const rows = db.prepare(`
      SELECT r.id, r.student_id AS studentId, u.name AS studentName, u.email AS studentEmail,
        r.item_id AS itemId, i.name AS itemName, i.category, i.location,
        r.pickup_date AS pickupDate, r.return_date AS returnDate, r.status, r.staff_note AS staffNote,
        r.created_at AS createdAt, r.updated_at AS updatedAt
      FROM requests r
      JOIN users u ON u.id = r.student_id
      JOIN items i ON i.id = r.item_id
      WHERE (? = 1 OR r.student_id = ?)
      ORDER BY r.created_at DESC, r.id DESC
    `).all(isStaff ? 1 : 0, req.user.id);
    res.json({ requests: rows });
  });

  app.post('/api/requests', requireRole(db, 'student'), (req, res) => {
    const itemId = positiveInteger(req.body?.itemId);
    if (!itemId) return sendError(res, 400, 'VALIDATION_ERROR', 'Choose a valid item.');
    const dateError = validateBorrowDates(req.body?.pickupDate, req.body?.returnDate);
    if (dateError) return sendError(res, 400, 'VALIDATION_ERROR', dateError);
    const item = db.prepare('SELECT id FROM items WHERE id = ? AND active = 1').get(itemId);
    if (!item) return sendError(res, 404, 'ITEM_UNAVAILABLE', 'This item is no longer available to request.');
    if (hasBookingConflict(db, itemId, req.body.pickupDate, req.body.returnDate)) {
      return sendError(res, 409, 'BOOKING_CONFLICT', 'This item is already booked for part of those dates.');
    }

    const result = db.prepare(`
      INSERT INTO requests (student_id, item_id, pickup_date, return_date)
      VALUES (?, ?, ?, ?)
    `).run(req.user.id, itemId, req.body.pickupDate, req.body.returnDate);
    res.status(201).json({ request: getRequest(db, Number(result.lastInsertRowid)) });
  });

  app.patch('/api/requests/:id/status', requireRole(db, 'staff'), (req, res) => {
    const requestId = positiveInteger(req.params.id);
    const newStatus = req.body?.status;
    if (!requestId || !Object.hasOwn(ALLOWED_TRANSITIONS, newStatus)) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Choose a valid request status.');
    }
    const note = req.body?.staffNote === undefined ? undefined : cleanText(req.body.staffNote, 500);
    if (req.body?.staffNote !== undefined && note === null) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Staff notes must be 500 characters or fewer.');
    }
    const result = runTransaction(db, () => {
      const current = db.prepare('SELECT * FROM requests WHERE id = ?').get(requestId);
      if (!current) return { error: [404, 'NOT_FOUND', 'Request not found.'] };
      if (!ALLOWED_TRANSITIONS[current.status].includes(newStatus)) {
        return { error: [409, 'INVALID_TRANSITION', `A ${current.status.replace('_', ' ')} request cannot be changed to ${newStatus.replace('_', ' ')}.`] };
      }
      if (newStatus === 'approved' && hasBookingConflict(
        db, current.item_id, current.pickup_date, current.return_date, current.id
      )) {
        return { error: [409, 'BOOKING_CONFLICT', 'Another approved or active request overlaps these dates.'] };
      }
      db.prepare(`
        UPDATE requests
        SET status = ?, staff_note = COALESCE(?, staff_note), updated_at = datetime('now')
        WHERE id = ?
      `).run(newStatus, note ?? null, requestId);
      return { request: getRequest(db, requestId) };
    });
    if (result.error) return sendError(res, ...result.error);
    res.json({ request: result.request });
  });

  app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: '1h' }));
  app.use('/api', (req, res) => sendError(res, 404, 'NOT_FOUND', 'API endpoint not found.'));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.type === 'entity.parse.failed') {
      return sendError(res, 400, 'INVALID_JSON', 'Request body must be valid JSON.');
    }
    if (error.type === 'entity.too.large') {
      return sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body is too large.');
    }
    console.error(error);
    sendError(res, 500, 'INTERNAL_ERROR', 'Something went wrong. Please try again.');
  });

  return app;
}

function requireRole(db, role) {
  return (req, res, next) => {
    const user = req.session.userId
      ? db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(req.session.userId)
      : null;
    if (!user) return sendError(res, 401, 'AUTH_REQUIRED', 'Please sign in to continue.');
    if (role && user.role !== role) return sendError(res, 403, 'FORBIDDEN', 'You do not have permission to do that.');
    req.user = user;
    next();
  };
}

function hasBookingConflict(db, itemId, pickupDate, returnDate, excludeId = 0) {
  const booking = db.prepare(`
    SELECT id FROM requests
    WHERE item_id = ? AND status IN (?, ?) AND id != ?
      AND pickup_date <= ? AND return_date >= ?
    LIMIT 1
  `).get(itemId, ...ACTIVE_BOOKING_STATUSES, excludeId, returnDate, pickupDate);
  return Boolean(booking);
}

function runTransaction(db, callback) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = callback();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function getUser(db, id) {
  return publicUser(db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(id));
}

function publicUser(user) {
  if (!user) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

function getItem(db, id) {
  const item = db.prepare(`
    SELECT id, name, category, description, location, active FROM items WHERE id = ?
  `).get(id);
  return item ? { ...item, active: Boolean(item.active) } : null;
}

function getRequest(db, id) {
  return db.prepare(`
    SELECT r.id, r.student_id AS studentId, u.name AS studentName, u.email AS studentEmail,
      r.item_id AS itemId, i.name AS itemName, i.category, i.location,
      r.pickup_date AS pickupDate, r.return_date AS returnDate, r.status, r.staff_note AS staffNote,
      r.created_at AS createdAt, r.updated_at AS updatedAt
    FROM requests r JOIN users u ON u.id = r.student_id JOIN items i ON i.id = r.item_id
    WHERE r.id = ?
  `).get(id);
}

function validateItem(body) {
  const item = {
    name: cleanText(body?.name, 80),
    category: cleanText(body?.category, 60),
    description: cleanText(body?.description, 500),
    location: cleanText(body?.location, 100)
  };
  if (Object.values(item).some((value) => !value)) {
    return { error: 'Name, category, description, and location are required.' };
  }
  return item;
}

function cleanText(value, maxLength) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text && text.length <= maxLength ? text : null;
}

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function isValidEmail(email) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function positiveInteger(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

function likePattern(value) {
  return `%${value.replace(/[\\%_]/g, '\\$&')}%`;
}

function safeEqual(expected, provided) {
  const left = Buffer.from(expected);
  const right = Buffer.from(provided);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => error ? reject(error) : resolve());
  });
}

function sendError(res, status, code, message) {
  res.status(status).json({ error: { code, message } });
}

module.exports = { createApp };
