// Booking rules shared by the browser (instant feedback) and the API (authoritative checks).
import type { Booking, Capacity, Status, Table } from './types.js';

/** Used for layouts that have no capacity set. */
export const DEFAULT_CAPACITY: Capacity = { total: 80, floors: {} };
export const OPEN = 660; // 11:00
export const CLOSE = 1380; // 23:00 (timeline end)
/** Longest a booking can run: the whole service day. */
export const MAX_DUR = 720;
/** Duration clamped to [30, time left until CLOSE] (never below 30). */
export const clampDur = (start: number, dur: number) => Math.max(30, Math.min(dur, CLOSE - start));
export const STEP = 15; // capacity is checked every 15 minutes
export const BUFFER = 15; // turnover minutes between bookings on the same table
export const GUEST_DAYS = 90; // how far ahead guests can book online
export const STAFF_DAYS = 365; // how far ahead staff can enter bookings
export const GUEST_MAX_PAX = 12;
export const GUEST_LEAD_MIN = 30; // online bookings for today need this much notice
export const TZ_OFFSET_MIN = 7 * 60; // Asia/Bangkok, no DST

/** Bookable arrival slots: 11:00–21:30 every 30 min. */
export const SLOTS = (() => { const a: number[] = []; for (let t = 660; t <= 1290; t += 30) a.push(t); return a; })();

export const durDefault = (p: number) => (p <= 2 ? 90 : p <= 4 ? 120 : 150);

/** Restaurant-local date (YYYY-MM-DD) and minutes since midnight. */
export function venueNow(d = new Date()) {
  const t = new Date(d.getTime() + TZ_OFFSET_MIN * 60_000);
  return { today: t.toISOString().slice(0, 10), now: t.getUTCHours() * 60 + t.getUTCMinutes() };
}

export const addDays = (s: string, n: number) => {
  const [y, m, d] = s.split('-').map(Number);
  const o = new Date(Date.UTC(y, m - 1, d + n));
  return o.toISOString().slice(0, 10);
};

export const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const noFor = (date: string, i: number) => `ES-${date.slice(2).replace(/-/g, '')}-${String(i).padStart(3, '0')}`;

/** Bookings that occupy a table / count toward capacity. */
export const isLive = (s: Status) => s === 'confirmed' || s === 'seated' || s === 'done';
export const live = (b: Pick<Booking, 'status'>) => isLive(b.status);

type Slot = Pick<Booking, 'id' | 'start' | 'dur' | 'pax' | 'status' | 'tables'>;

/** Guests in house per 15-minute slot from open to close, for one day's bookings. */
export function guestCurve(day: Slot[], excl?: string) {
  const bs = day.filter(b => live(b) && b.id !== excl);
  const out: number[] = [];
  for (let t = OPEN; t < CLOSE; t += STEP) out.push(bs.reduce((a, b) => a + (b.start <= t && t < b.start + b.dur ? b.pax : 0), 0));
  return out;
}

export function peakIn(day: Slot[], s: number, e: number, excl?: string) {
  const c = guestCurve(day, excl); let m = 0;
  for (let t = s; t < e; t += STEP) { const i = (t - OPEN) / STEP; if (i >= 0 && i < c.length) m = Math.max(m, c[i]); }
  return m;
}

/** A live booking on table `tid` that overlaps [s, e) once `buffer` reset minutes are added between them. */
export function findClash<T extends Slot>(day: T[], tid: string, s: number, e: number, excl?: string, buffer = BUFFER): T | undefined {
  return day.find(b => b.id !== excl && live(b) && b.tables.includes(tid) && b.start < e + buffer && s < b.start + b.dur + buffer);
}

type TableRef = Pick<Table, 'id' | 'floor' | 'label'>;

/** Display name for a table id, e.g. "1-T8"; falls back to the id. */
export function tableName(id: string, tables: TableRef[]) {
  const t = tables.find(x => x.id === id);
  return t ? `${t.floor}-${t.label}` : id;
}
export const tableNames = (ids: string[], tables: TableRef[], sep = '+') => ids.map(id => tableName(id, tables)).join(sep);

/** Floor a booking sits on: the floor of its first table in the layout (null if none). */
export function bookingFloor(b: Pick<Booking, 'tables'>, tables: TableRef[]) {
  for (const id of b.tables) { const t = tables.find(x => x.id === id); if (t) return t.floor; }
  return null;
}

export const capColor = (v: number, cap: number) => (v >= cap * 0.9 ? '#A3322A' : v >= cap * 0.7 ? '#D98A5F' : '#E9C3AA');

/**
 * Returns a Thai error message if `b` would double-book a table, push the house over the layout's total,
 * or push its floor over the floor limit; otherwise null. `tables` is the day's layout.
 */
export function checkBooking(b: Slot & { name?: string }, day: (Slot & { name: string })[], ctx: { cap: Capacity; tables?: TableRef[]; buffer?: number }): string | null {
  if (!live(b)) return null;
  const { cap, tables, buffer = BUFFER } = ctx;
  const ids = tables ? new Set(tables.map(t => t.id)) : null;
  for (const t of b.tables) {
    if (ids && !ids.has(t)) continue;
    const c = findClash(day, t, b.start, b.start + b.dur, b.id, buffer);
    if (c) return `ชนกับ ${c.name} ที่โต๊ะ ${tables ? tableName(t, tables) : t} (${hm(c.start)}–${hm(c.start + c.dur)}${buffer ? ` + เตรียมโต๊ะ ${buffer} นาที` : ''})`;
  }
  const pk = peakIn(day, b.start, b.start + b.dur, b.id) + b.pax;
  if (pk > cap.total) return `ลูกค้าในร้านจะเป็น ${pk} คน — เกินเพดาน ${cap.total} คน`;
  if (tables) {
    const f = bookingFloor(b, tables), lim = f != null ? cap.floors[String(f)] : 0;
    if (f != null && lim > 0) {
      const onFloor = day.filter(x => bookingFloor(x, tables) === f);
      const fp = peakIn(onFloor, b.start, b.start + b.dur, b.id) + b.pax;
      if (fp > lim) return `ชั้น ${f} จะมีลูกค้า ${fp} คน — เกินเพดานชั้นนี้ ${lim} คน`;
    }
  }
  return null;
}
