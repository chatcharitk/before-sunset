// Creates tables and the default 'ปกติ' layout. Usage: npm run db:migrate (reads DATABASE_URL from .env.local)
import { readFileSync } from 'node:fs';
import { db } from '../server/db.js';
import { DEFAULT_TABLES, DEFAULT_TOTAL } from '../shared/floor.js';

const url = process.env.DATABASE_URL;
if (!url) { console.error('DATABASE_URL is not set. Put it in .env.local (see .env.example).'); process.exit(1); }

const ddl = readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8');
for (const stmt of ddl.split(/;\s*$/m).map(s => s.replace(/^\s*--.*$/gm, '').trim()).filter(Boolean)) {
  await db.query(stmt);
}
await db.query(`insert into layouts (id, name, tables, capacity) values ('daily', 'ปกติ', $1, $2) on conflict (id) do nothing`, [JSON.stringify(DEFAULT_TABLES()), JSON.stringify({ total: DEFAULT_TOTAL, floors: {} })]);

const [{ n }] = await db.query<{ n: number }>(`select count(*)::int as n from bookings`);
console.log(`Migration complete. bookings: ${n}`);
process.exit(0);
