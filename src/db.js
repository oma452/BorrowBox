const bcrypt = require('bcryptjs');
const { DatabaseSync } = require('node:sqlite');
const session = require('express-session');

const demoUsers = [
  {
    name: 'Taylor Student',
    email: 'student@borrowbox.edu',
    password: 'BorrowBoxStudent!26',
    role: 'student'
  },
  {
    name: 'Jordan Staff',
    email: 'staff@borrowbox.edu',
    password: 'BorrowBoxStaff!26',
    role: 'staff'
  }
];

const ITEM_CONDITIONS = ['New', 'Good', 'Fair', 'Worn'];

const demoItems = [
  ['USB-C Charger', 'Electronics', 'A 65W USB-C charger for laptops and phones.', 'Library Service Desk', 'Good'],
  ['Scientific Calculator', 'Study tools', 'A scientific calculator for coursework and exams.', 'Library Service Desk', 'Good'],
  ['HDMI Adapter Kit', 'Electronics', 'USB-C to HDMI and DisplayPort adapters in a compact kit.', 'Media Lab', 'New'],
  ['Arduino Lab Kit', 'Lab equipment', 'A starter kit with an Arduino board, cables, and components.', 'Engineering Lab', 'Fair'],
  ['Noise-cancelling Headphones', 'Study tools', 'Over-ear headphones for quiet study sessions.', 'Student Hub', 'Good'],
  ['Portable Projector', 'Presentation', 'A compact projector with HDMI and USB-C connections.', 'Media Lab', 'Good'],
  ['Lab Coat (Size M)', 'Lab equipment', 'A size M lab coat for chemistry and biology labs.', 'Chemistry Lab', 'Good'],
  ['Umbrella', 'Other', 'A large umbrella for rainy days on campus.', 'Student Hub', 'Good']
];

function createDatabase(file = process.env.BORROWBOX_DB || './data/borrowbox.sqlite') {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  return db;
}

function initializeDatabase(db, options = {}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('student', 'staff')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      location TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS requests (
      id INTEGER PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES users(id),
      item_id INTEGER NOT NULL REFERENCES items(id),
      pickup_date TEXT NOT NULL,
      return_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected', 'picked_up', 'returned')),
      staff_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      CHECK (return_date >= pickup_date)
    );

    CREATE INDEX IF NOT EXISTS requests_item_dates
      ON requests(item_id, status, pickup_date, return_date);
    CREATE INDEX IF NOT EXISTS requests_student_created
      ON requests(student_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS sessions (
      sid TEXT PRIMARY KEY,
      sess TEXT NOT NULL,
      expires INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
  `);

  // Columns added after the first release. Adding them this way also upgrades
  // database files created by earlier versions.
  addColumnIfMissing(db, 'items', 'item_condition',
    `TEXT NOT NULL DEFAULT 'Good' CHECK (item_condition IN (${ITEM_CONDITIONS.map((value) => `'${value}'`).join(', ')}))`);
  addColumnIfMissing(db, 'requests', 'contact', "TEXT NOT NULL DEFAULT ''");

  seedItems(db);
  // Demo accounts have published passwords, so they are only created when the
  // app is explicitly running in development (or when a caller opts in).
  if (options.seedDemoUsers ?? process.env.NODE_ENV === 'development') {
    for (const user of demoUsers) {
      insertUserIfMissing(db, user);
    }
  }

  if (options.bootstrapStaffEmail || options.bootstrapStaffPassword) {
    if (
      typeof options.bootstrapStaffEmail !== 'string'
      || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(options.bootstrapStaffEmail)
      || typeof options.bootstrapStaffPassword !== 'string'
      || options.bootstrapStaffPassword.length < 10
      || Buffer.byteLength(options.bootstrapStaffPassword, 'utf8') > 72
    ) {
      throw new Error('Bootstrap staff setup requires a valid email and a password of at least 10 characters and no more than 72 UTF-8 bytes.');
    }
    insertUserIfMissing(db, {
      name: options.bootstrapStaffName || 'BorrowBox Administrator',
      email: options.bootstrapStaffEmail,
      password: options.bootstrapStaffPassword,
      role: 'staff'
    });
  }
}

function addColumnIfMissing(db, table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!columns.some(({ name }) => name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function seedItems(db) {
  const addItem = db.prepare(`
    INSERT OR IGNORE INTO items (name, category, description, location, item_condition)
    VALUES (?, ?, ?, ?, ?)
  `);
  for (const item of demoItems) addItem.run(...item);
}

function insertUserIfMissing(db, { name, email, password, role }) {
  if (!name || !email || !password) return;
  const exists = db.prepare('SELECT id FROM users WHERE email = ? COLLATE NOCASE').get(email);
  if (!exists) {
    db.prepare(`
      INSERT INTO users (name, email, password_hash, role)
      VALUES (?, ?, ?, ?)
    `).run(name.trim(), email.trim().toLowerCase(), bcrypt.hashSync(password, 10), role);
  }
}

const SESSION_PRUNE_INTERVAL_MS = 15 * 60 * 1000;

class SqliteSessionStore extends session.Store {
  constructor(db) {
    super();
    this.db = db;
    this.lastPrunedAt = 0;
    this.pruneSessions = db.prepare('DELETE FROM sessions WHERE expires <= ?');
    this.getSession = db.prepare('SELECT sess, expires FROM sessions WHERE sid = ?');
    this.setSession = db.prepare(`
      INSERT INTO sessions (sid, sess, expires) VALUES (?, ?, ?)
      ON CONFLICT(sid) DO UPDATE SET sess = excluded.sess, expires = excluded.expires
    `);
    this.deleteSession = db.prepare('DELETE FROM sessions WHERE sid = ?');
    this.touchSession = db.prepare('UPDATE sessions SET expires = ? WHERE sid = ?');
  }

  get(sid, callback) {
    try {
      const row = this.getSession.get(sid);
      if (!row) return callback(null, null);
      if (row.expires <= Date.now()) {
        this.deleteSession.run(sid);
        return callback(null, null);
      }
      callback(null, JSON.parse(row.sess));
    } catch (error) {
      callback(error);
    }
  }

  // Removes expired sessions. Called lazily from set() so the table cannot grow
  // without bound, without needing a background timer.
  pruneExpired(now = Date.now()) {
    this.lastPrunedAt = now;
    return Number(this.pruneSessions.run(now).changes);
  }

  set(sid, sess, callback = () => {}) {
    try {
      if (Date.now() - this.lastPrunedAt >= SESSION_PRUNE_INTERVAL_MS) this.pruneExpired();
      const expires = sess.cookie?.expires ? new Date(sess.cookie.expires).getTime() : Date.now() + 86400000;
      this.setSession.run(sid, JSON.stringify(sess), expires);
      callback(null);
    } catch (error) {
      callback(error);
    }
  }

  touch(sid, sess, callback = () => {}) {
    try {
      const expires = sess.cookie?.expires ? new Date(sess.cookie.expires).getTime() : Date.now() + 86400000;
      this.touchSession.run(expires, sid);
      callback(null);
    } catch (error) {
      callback(error);
    }
  }

  destroy(sid, callback = () => {}) {
    try {
      this.deleteSession.run(sid);
      callback(null);
    } catch (error) {
      callback(error);
    }
  }
}

module.exports = { ITEM_CONDITIONS, createDatabase, initializeDatabase, SqliteSessionStore };
