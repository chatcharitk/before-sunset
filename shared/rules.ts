// Booking rules shared by the browser (instant feedback) and the API (authoritative checks).
import type { Booking, Capacity, PriceTier, Settings, Status, Table, Zone } from './types.js';

/** Used for layouts that have no capacity set. */
export const DEFAULT_CAPACITY: Capacity = { total: 80, floors: {} };
export const OPEN = 660; // 11:00
export const CLOSE = 1380; // 23:00 (timeline end)
/** Longest a booking can run: the whole service day. */
export const MAX_DUR = 720;
/** Duration clamped to [30, time left until CLOSE] (never below 30). */
export const clampDur = (start: number, dur: number) => Math.max(30, Math.min(dur, CLOSE - start));
export const STEP = 15; // capacity is checked every 15 minutes
/** Turnover minutes between bookings on the same table. The restaurant books back-to-back (meeting 10 Nov 2026). */
export const BUFFER = 0;
export const GUEST_DAYS = 90; // how far ahead guests can book online
export const STAFF_DAYS = 365; // how far ahead staff can enter bookings
/** Largest online party (Non-Riverside); Riverside allows fewer, see zoneMax. */
export const GUEST_MAX_PAX = 8;
/** Standard table time; staff can extend it. */
export const STAY = 120;
export const GUEST_LEAD_MIN = 30; // online bookings for today need this much notice
export const TZ_OFFSET_MIN = 7 * 60; // Asia/Bangkok, no DST

export const ONLINE_OPEN = 660; // 11:00 first online booking
export const ONLINE_LAST = 1200; // 20:00 online booking closes
export const KITCHEN_CLOSE = 1275; // 21:15
const slots = (from: number, to: number) => { const a: number[] = []; for (let t = from; t <= to; t += 30) a.push(t); return a; };
/** Staff arrival slots: 11:00–21:00 every 30 min. */
export const SLOTS = slots(OPEN, 1260);
/** Online arrival slots: 11:00–20:00 every 30 min. */
export const GUEST_SLOTS = slots(ONLINE_OPEN, ONLINE_LAST);

/** Default table time: 2 hours for every party size. */
export const durDefault = (_pax?: number) => STAY;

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
export const isLive = (s: Status) => s === 'pending' || s === 'confirmed' || s === 'seated' || s === 'done';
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

// ---------- zones and Minimum Spending ----------

/** A table's zone; tables without one are Riverside when they sit outside the glass line (floor 1) or on the balcony (floor 2). */
export const tableZone = (t: Pick<Table, 'zone' | 'floor' | 'y'>): Zone => t.zone ?? ((t.floor === 1 ? t.y < 24.4 : t.y < 15.8) ? 'river' : 'inside');
export const ZONE_NAME: Record<Zone, string> = { river: 'Riverside', inside: 'Non-Riverside' };

export const DEFAULT_SETTINGS: Settings = {
  pricing: {
    river: [{ upTo: 2, weekday: 1500, holiday: 2500 }, { upTo: 4, weekday: 2500, holiday: 3500 }, { upTo: 6, weekday: 3500, holiday: 4500 }],
    inside: [{ upTo: 4, weekday: 2000, holiday: 2000 }, { upTo: 6, weekday: 3000, holiday: 3000 }, { upTo: 8, weekday: 4000, holiday: 4000 }],
  },
  holidays: [],
  email: { enabled: true, events: { created: true, confirmed: true, changed: true, cancelled: true, other: true }, toAdmin: true, toGuest: true, admins: ['Service@salaarun.com'] },
};

/** Settings with any missing parts filled from the defaults. */
export function withDefaults(s: Partial<Settings> | null | undefined): Settings {
  const d = DEFAULT_SETTINGS;
  return {
    pricing: { ...d.pricing, ...(s?.pricing || {}) },
    holidays: s?.holidays || d.holidays,
    email: { ...d.email, ...(s?.email || {}), events: { ...d.email.events, ...(s?.email?.events || {}) } },
  };
}

const sortTiers = (t: PriceTier[]) => [...t].sort((a, b) => a.upTo - b.upTo);
/** Largest party a zone takes online (above it: contact the restaurant). */
export const zoneMax = (s: Settings, z: Zone) => Math.max(0, ...s.pricing[z].map(t => t.upTo));
export const isHoliday = (s: Settings, date: string) => s.holidays.includes(date);
/** Minimum Spending for a party in a zone on a date, or null when the party is too large for online booking. */
export function minSpendFor(s: Settings, z: Zone, pax: number, date: string): number | null {
  const tier = sortTiers(s.pricing[z]).find(t => pax <= t.upTo);
  return tier ? (isHoliday(s, date) ? tier.holiday : tier.weekday) : null;
}

/** Tables free for [start, start + dur) on a day. */
export function freeTables<T extends Pick<Table, 'id'>>(day: Slot[], tables: T[], start: number, dur: number, excl?: string) {
  return tables.filter(t => !findClash(day, t.id, start, start + dur, excl, BUFFER));
}

/**
 * Checks a guest's table choice: all tables free, on one floor and in one zone, enough chairs, party within the zone limit.
 * Returns a Thai error or the zone.
 */
export function checkTableChoice(ids: string[], pax: number, all: Table[], day: Slot[], start: number, dur: number, s: Settings): { error: string } | { zone: Zone } {
  const ts = ids.map(id => all.find(t => t.id === id));
  if (!ts.length || ts.some(t => !t)) return { error: 'ไม่พบโต๊ะที่เลือก กรุณาเลือกใหม่' };
  const list = ts as Table[];
  const zone = tableZone(list[0]);
  if (list.some(t => tableZone(t) !== zone || t.floor !== list[0].floor)) return { error: 'กรุณาเลือกโต๊ะในโซนและชั้นเดียวกัน' };
  if (pax > zoneMax(s, zone)) return { error: `โซน ${ZONE_NAME[zone]} รับจองออนไลน์ได้ไม่เกิน ${zoneMax(s, zone)} ท่าน กรุณาติดต่อร้าน` };
  if (list.reduce((a, t) => a + t.seats, 0) < pax) return { error: 'ที่นั่งของโต๊ะที่เลือกไม่พอ กรุณาเลือกเพิ่ม' };
  if (freeTables(day, list, start, dur).length !== list.length) return { error: 'โต๊ะที่เลือกถูกจองแล้ว กรุณาเลือกโต๊ะอื่น' };
  return { zone };
}
