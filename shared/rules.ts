// Booking rules shared by the browser (instant feedback) and the API (authoritative checks).
import type { Booking, Status } from './types.js';

export const CAP = 80; // max guests in the restaurant at once
export const OPEN = 660; // 11:00
export const CLOSE = 1380; // 23:00 (timeline end)
export const STEP = 15; // capacity is checked every 15 minutes
export const BUFFER = 15; // turnover minutes between bookings on the same table
export const GUEST_DAYS = 30; // how far ahead guests can book online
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

export function findClash<T extends Slot>(day: T[], tid: string, s: number, e: number, excl?: string): T | undefined {
  return day.find(b => b.id !== excl && live(b) && b.tables.includes(tid) && b.start < e + BUFFER && s < b.start + b.dur + BUFFER);
}

/**
 * Returns a Thai error message if `b` would double-book a table or push the house over CAP,
 * otherwise null. `tableIds` limits the clash check to tables in the day's layout.
 */
export function checkBooking(b: Slot & { name?: string }, day: (Slot & { name: string })[], tableIds?: Set<string>): string | null {
  if (!live(b)) return null;
  for (const t of b.tables) {
    if (tableIds && !tableIds.has(t)) continue;
    const c = findClash(day, t, b.start, b.start + b.dur, b.id);
    if (c) return `ชนกับ ${c.name} ที่โต๊ะ ${t} (${hm(c.start)}–${hm(c.start + c.dur)} + เตรียมโต๊ะ ${BUFFER} นาที)`;
  }
  const pk = peakIn(day, b.start, b.start + b.dur, b.id) + b.pax;
  if (pk > CAP) return `ลูกค้าในร้านจะเป็น ${pk} คน — เกินเพดาน ${CAP} คน`;
  return null;
}
