require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const { createApp } = require('./app');
const { createDatabase } = require('./db');

const databaseFile = process.env.BORROWBOX_DB || './data/borrowbox.sqlite';
fs.mkdirSync(path.dirname(path.resolve(databaseFile)), { recursive: true });

const db = createDatabase(databaseFile);
const app = createApp({
  db,
  bootstrapStaffEmail: process.env.BOOTSTRAP_STAFF_EMAIL,
  bootstrapStaffPassword: process.env.BOOTSTRAP_STAFF_PASSWORD,
  bootstrapStaffName: process.env.BOOTSTRAP_STAFF_NAME
});

const port = Number(process.env.PORT) || 3000;
const server = app.listen(port, () => {
  console.log(`BorrowBox is running at http://localhost:${port}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
