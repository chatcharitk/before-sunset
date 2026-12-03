import { Pool, neon, neonConfig } from '@neondatabase/serverless';
import ws from 'ws';
import type { Booking, Capacity, Settings, Table } from '../shared/types.js';
import { DEFAULT_CAPACITY, withDefaults } from '../shared/rules.js';
import { HttpError } from './http.js';

neonConfig.webSocketConstructor = ws;

function url() {
  const u = process.env.DATABASE_URL;
  if (!u) throw new HttpError(500, 'DATABASE_URL is not set');
  return u;
}

type Row = Record<string, unknown>;
export interface Db { query<T = Row>(text: string, params?: unknown[]): Promise<T[]> }

/** A localhost DATABASE_URL (e.g. Postgres.app) uses node-postgres; anything else uses Neon's serverless driver. */
const isLocal = () => /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(url());
let localPool: import('pg').Pool | undefined;
async function local() {
  if (!localPool) { const pg = (await import('pg')).default; localPool = new pg.Pool({ connectionString: url() }); }
  return localPool;
}

/** One-shot queries (Neon: over HTTP, fast, no transaction). */
export const db: Db = {
  async query<T>(text: string, params: unknown[] = []) {
    if (isLocal()) return (await (await local()).query(text, params)).rows as T[];
    return (await neon(url()).query(text, params)) as T[];
  },
};

/** Interactive transaction (Neon: over WebSocket). Use for read-check-write sequences. */
export async function tx<T>(fn: (q: Db) => Promise<T>): Promise<T> {
  const pool = isLocal() ? null : new Pool({ connectionString: url() });
  type Client = { query(text: string, params?: unknown[]): Promise<{ rows: unknown[] }>; release(): void };
  const client = (pool ? await pool.connect() : await (await local()).connect()) as unknown as Client;
  const q: Db = { async query<R>(text: string, params: unknown[] = []) { return (await client.query(text, params)).rows as R[]; } };
  try {
    await client.query('begin');
    const r = await fn(q);
    await client.query('commit');
    return r;
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
    await pool?.end();
  }
}

/** Serialises writes for one service date so capacity / table checks can't race. */
export const lockDate = (q: Db, date: string) => q.query(`select pg_advisory_xact_lock(hashtext('bookings:' || $1))`, [date]);

export const BOOKING_COLS = `id, id as no, date::text as date, name, pax, start_min as start, dur, channel, phone, email,
  contact_via as "contactVia", note, tables, status, deposit, min_spend as "minSpend", diets, spice, menu, pay_by as "payBy", slip_at as "slipAt"`;

/**
 * Releases online event bookings whose deposit time ran out without payment or a slip (optionally only on one date).
 * Run before reading a day's bookings, so expired holds never block a table.
 */
export const expireHolds = (q: Db, date?: string) => q.query(
  `update bookings set status = 'cancelled', tables = '{}', updated_at = now(),
     note = trim(both ' ·' from note || ' · ยกเลิกอัตโนมัติ: ไม่ได้ชำระมัดจำภายในเวลา')
   where status = 'pending' and pay_by < now() and slip_at is null and deposit is null and ($1::date is null or date = $1::date)`, [date ?? null]);

export const dayBookings = (q: Db, date: string) => q.query<Booking>(`select ${BOOKING_COLS} from bookings where date = $1`, [date]);

/** The layout in force on a date: its tables and capacity. */
export async function dayLayout(q: Db, date: string): Promise<{ tables: Table[]; capacity: Capacity }> {
  const rows = await q.query<{ tables: Table[]; capacity: Capacity }>(
    `select l.tables, l.capacity from layouts l where l.id = coalesce((select layout_id from day_layouts where date = $1), 'daily')`, [date]);
  return { tables: rows[0]?.tables || [], capacity: rows[0]?.capacity || DEFAULT_CAPACITY };
}

/** Next BS-YYMMDD-NNN number for a date. Call inside a tx holding lockDate. */
export async function nextBookingNo(q: Db, date: string) {
  const [{ n }] = await q.query<{ n: number }>(
    `select coalesce(max(substring(id from 11)::int), 0) + 1 as n from bookings where date = $1`, [date]);
  return `BS-${date.slice(2).replace(/-/g, '')}-${String(n).padStart(3, '0')}`;
}

/** Fixed-window limiter; throws 429 when `key` exceeded `max` hits in `windowSec`. */
export async function rateLimit(key: string, max: number, windowSec: number) {
  const [{ n }] = await db.query<{ n: number }>(
    `with del as (delete from rate_hits where key = $1 and at < now() - make_interval(secs => $2))
     select count(*)::int as n from rate_hits where key = $1 and at >= now() - make_interval(secs => $2)`, [key, windowSec]);
  if (n >= max) throw new HttpError(429, 'มีการเรียกใช้บ่อยเกินไป กรุณาลองใหม่ภายหลัง', 'rate');
  await db.query(`insert into rate_hits (key) values ($1)`, [key]);
}

/** Restaurant settings (pricing, festival days, email), with defaults for anything not saved yet. */
export async function getSettings(q: Db): Promise<Settings> {
  const rows = await q.query<{ value: Partial<Settings> }>(`select value from settings where key = 'main'`);
  return withDefaults(rows[0]?.value);
}
