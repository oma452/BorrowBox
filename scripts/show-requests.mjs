// Prints the rows of the requests table, for the live demo.
// Usage: node scripts/show-requests.mjs [path-to-database]
// Reads only; it does not change the database.
import dotenv from 'dotenv';
import { DatabaseSync } from 'node:sqlite';

dotenv.config({ quiet: true });

const file = process.argv[2] || process.env.BORROWBOX_DB || './data/borrowbox.sqlite';
const db = new DatabaseSync(file);
const rows = db.prepare(`
  SELECT r.id, i.name AS item, u.email AS student, r.pickup_date AS pickup,
    r.return_date AS "return", r.status, r.updated_at AS updated
  FROM requests r
  JOIN items i ON i.id = r.item_id
  JOIN users u ON u.id = r.student_id
  ORDER BY r.id
`).all();
console.log(`Database: ${file}`);
if (rows.length === 0) console.log('No requests yet.');
else console.table(rows.map((row) => ({ ...row })));
db.close();
