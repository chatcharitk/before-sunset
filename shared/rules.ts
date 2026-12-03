// Booking rules shared by the browser (instant feedback) and the API (authoritative checks).
import type { BookDays, Booking, Capacity, MenuPick, SetMenu, PriceTier, Settings, Status, Table, Zone } from './types.js';
import { FLOORS } from './floor.js';

/** Used for layouts that have no capacity set. */
export const DEFAULT_CAPACITY: Capacity = { total: 30, floors: {} };
export const OPEN = 660; // 11:00
/** Timeline end: 00:30 after midnight, so late event sittings (e.g. New Year's Eve 22:00–00:30) fit on the service day. */
export const CLOSE = 1470;
/** Longest a booking can run: the whole service day. */
export const MAX_DUR = 720;
/** Duration clamped to [30, time left until CLOSE] (never below 30). */
export const clampDur = (start: number, dur: number) => Math.max(30, Math.min(dur, CLOSE - start));
export const STEP = 15; // capacity is checked every 15 minutes
/** Turnover minutes between bookings on the same table. The restaurant books back-to-back (meeting 10 Nov 2026). */
export const BUFFER = 0;
export const GUEST_DAYS = 90; // how far ahead guests can book online
export const STAFF_DAYS = 365; // how far ahead staff can enter bookings
/** Hard ceiling for an online party. The real limit is each area's own maximum (zoneMax, set in Settings); larger groups contact the restaurant on LINE. */
export const GUEST_MAX_PAX = 40;
/** Standard table time; staff can extend it. */
export const STAY = 120;
export const GUEST_LEAD_MIN = 30; // online bookings for today need this much notice
/** Guests can change or cancel their own booking online until this many minutes before it starts. */
export const GUEST_CHANGE_CUTOFF_MIN = 120;
/** Can the guest still change or cancel this booking online? Paid bookings go through the restaurant. */
export function guestCanChange(b: { status: string; date: string; start: number; deposit: unknown; slipAt?: string | null }, today: string, now: number) {
  if (b.status !== 'pending' && b.status !== 'confirmed') return false;
  // Paid, or a slip is waiting to be checked: changes go through the restaurant (refunds).
  if (b.deposit || b.slipAt) return false;
  return b.date > today || (b.date === today && b.start - now >= GUEST_CHANGE_CUTOFF_MIN);
}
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

/** Clock time; past midnight wraps (1470 → 00:30). */
export const hm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const noFor = (date: string, i: number) => `BS-${date.slice(2).replace(/-/g, '')}-${String(i).padStart(3, '0')}`;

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
  return t ? (FLOORS.length > 1 ? `${t.floor}-${t.label}` : t.label) : id;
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

// ---------- areas and Minimum Spending ----------

export const ZONES: Zone[] = ['front', 'back', 'balcony', 'room'];
/** Colour that marks each area on the plans. */
export const ZONE_COLOR: Record<Zone, string> = { front: '#2E7D7A', back: '#3F6E9E', balcony: '#B5793A', room: '#7A5BA6' };
export const ZONE_NAME: Record<Zone, string> = { front: 'Front Row', back: 'Back Row', balcony: 'Outdoor Balcony', room: 'Balcony Room' };
/** One line about each area for the guest page. */
export const ZONE_INFO: Record<Zone, string> = {
  front: 'River Room แถวหน้า ติดกระจก วิววัดอรุณเต็มตา · โต๊ะกลม 2–3 ท่าน',
  back: 'River Room แถวหลัง ที่นั่งเดี่ยวยกระดับ หันหน้าสู่แม่น้ำ · มาคนเดียวได้',
  balcony: 'ระเบียงเปิดโล่ง รับลมริมน้ำ · โต๊ะกลม 2 ท่าน',
  room: 'ห้องด้านใน ที่นั่งเคาน์เตอร์ (มาคนเดียวได้) และโต๊ะ 3–4 ท่าน',
};
/** A table's area; tables without one count as Balcony Room. */
export const tableZone = (t: Pick<Table, 'zone'>): Zone => t.zone ?? 'room';

/** Amount 0 = no Minimum Spending: the booking is confirmed straight away. */
export const DEFAULT_SETTINGS: Settings = {
  pricing: {
    front: [{ upTo: 3, weekday: 0, holiday: 0 }],
    back: [{ upTo: 6, weekday: 0, holiday: 0 }],
    balcony: [{ upTo: 8, weekday: 0, holiday: 0 }],
    room: [{ upTo: 4, weekday: 0, holiday: 0 }],
  },
  holidays: [],
  email: { enabled: false, events: { created: true, confirmed: true, changed: true, cancelled: true, other: true }, toAdmin: true, toGuest: true, admins: [] },
  promptpay: { id: '', name: '' },
  online: { mode: 'all', week: [0, 1, 2, 3, 4, 5, 6] },
};

/** Settings with any missing parts filled from the defaults. */
export function withDefaults(s: Partial<Settings> | null | undefined): Settings {
  const d = DEFAULT_SETTINGS;
  const pricing = { ...d.pricing };
  for (const z of ZONES) if (s?.pricing?.[z]?.length) pricing[z] = s.pricing[z];
  return {
    pricing,
    // Older settings kept dates only.
    holidays: (s?.holidays || d.holidays).map(h => (typeof h === 'string' ? { date: h, name: '', detail: '' } : h)).sort((a, b) => a.date.localeCompare(b.date)),
    email: { ...d.email, ...(s?.email || {}), events: { ...d.email.events, ...(s?.email?.events || {}) } },
    promptpay: { ...d.promptpay, ...(s?.promptpay || {}) },
    online: { ...d.online, ...(s?.online || {}) },
  };
}

/** Day of the week of a YYYY-MM-DD date, 0 = Sunday. */
export const weekday = (date: string) => new Date(date + 'T00:00:00Z').getUTCDay();
/** Is `date` open for online booking by the restaurant's choice of days? Event days are always open. (Ignores the booking window.) */
export function bookableDay(days: BookDays, date: string, isEvent: boolean) {
  return isEvent || days.mode === 'all' || (days.mode === 'week' && days.week.includes(weekday(date)));
}
/** Can guests book `date` online: within the booking window and on a day the restaurant opened. */
export function guestDayOpen(s: Settings, date: string, today: string) {
  return date >= today && date < addDays(today, GUEST_DAYS) && bookableDay(s.online, date, !!eventOn(s, date));
}

// ---------- event days (sittings, set menus, deposit) ----------

/** Default time guests get to pay an event deposit. */
export const PAY_MIN = 30;
/** The event set-up for a date: a festival day with at least one sitting and one set menu, else null. */
export function eventOn(s: Settings, date: string) {
  const h = holidayOn(s, date);
  return h && h.sittings?.length && h.menus?.length ? { ...h, sittings: h.sittings, menus: h.menus, payMin: h.payMin || PAY_MIN } : null;
}
/** Deposit for the picked sets (0 when none of them asks for one). */
/** What the guest pays for the picked menus: price plus the area's seat surcharge, per set. */
export const menuTotal = (picks: Pick<MenuPick, 'qty' | 'price' | 'extra'>[]) => picks.reduce((a, p) => a + p.qty * (p.price + (p.extra || 0)), 0);
/** Set menus served at the sitting starting at `start` (a menu with no sittings listed is served at all of them). */
export const menusFor = <M extends Pick<SetMenu, 'sittings'>>(menus: M[], start: number | null) =>
  start == null ? [] : menus.filter(m => !m.sittings?.length || m.sittings.includes(start));
/** e.g. "Set A ×2, Set B ×1" */
export const menuText = (picks: Pick<MenuPick, 'name' | 'qty'>[]) => picks.map(p => `${p.name} ×${p.qty}`).join(', ');

const sortTiers = (t: PriceTier[]) => [...t].sort((a, b) => a.upTo - b.upTo);
/** Largest party an area takes online (above it: contact the restaurant). */
export const zoneMax = (s: Settings, z: Zone) => Math.max(0, ...s.pricing[z].map(t => t.upTo));
export const holidayOn = (s: Settings, date: string) => s.holidays.find(h => h.date === date);
export const isHoliday = (s: Settings, date: string) => !!holidayOn(s, date);
/** Minimum Spending for a party in an area on a date (0 = none), or null when the party is too large for online booking. */
export function minSpendFor(s: Settings, z: Zone, pax: number, date: string): number | null {
  const tier = sortTiers(s.pricing[z]).find(t => pax <= t.upTo);
  return tier ? (isHoliday(s, date) ? tier.holiday : tier.weekday) : null;
}

/** Tables free for [start, start + dur) on a day. */
export function freeTables<T extends Pick<Table, 'id'>>(day: Slot[], tables: T[], start: number, dur: number, excl?: string) {
  return tables.filter(t => !findClash(day, t.id, start, start + dur, excl, BUFFER));
}

const tMin = (t: Table) => t.min ?? 2;
const tMax = (t: Table) => t.max ?? t.seats;

/** Distance between two tables on the plan (both on one floor). */
const gap = (a: Table, b: Table) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Tables pushed together anywhere in the area: from each table, keep adding the nearest table on the same floor
 * until the group seats the party. Used when no single table or row join fits (e.g. a group larger than any table).
 */
function merges(area: Table[], pax: number): Table[][] {
  const out: Table[][] = [];
  for (const t of area) {
    const run = [t];
    let cap = tMax(t);
    const rest = area.filter(o => o !== t && o.floor === t.floor);
    while (cap < pax && rest.length) {
      // Nearest to any table already in the group, so the group grows as one block.
      rest.sort((a, b) => Math.min(...run.map(r => gap(a, r))) - Math.min(...run.map(r => gap(b, r))));
      const n = rest.shift()!;
      run.push(n); cap += tMax(n);
    }
    if (cap >= pax && run.length > 1) out.push(run);
  }
  return out;
}

/** Every way to seat `pax` in an area: one table, neighbouring tables in the same row (no table left unused), or nearby tables pushed together. */
function seatings(area: Table[], pax: number): Table[][] {
  const out: Table[][] = [];
  for (const t of area) if (pax >= tMin(t) && pax <= tMax(t)) out.push([t]);
  const rows = new Map<string, Table[]>();
  for (const t of area) if (t.row) rows.set(t.row, [...(rows.get(t.row) || []), t]);
  for (const row of rows.values()) {
    row.sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0) || a.x - b.x || a.y - b.y);
    for (let i = 0; i < row.length; i++) for (let j = i + 2; j <= row.length; j++) {
      const run = row.slice(i, j), cap = run.reduce((a, t) => a + tMax(t), 0), less = cap - Math.min(...run.map(tMax));
      if (pax <= cap && pax > less) out.push(run);
    }
  }
  if (!out.length) out.push(...merges(area, pax));
  return out;
}

/** Can an area ever seat this party (ignoring other bookings)? */
export const zoneFits = (tables: Table[], z: Zone, pax: number) => seatings(tables.filter(t => tableZone(t) === z), pax).length > 0;
/** Seats in an area when every table is used (tables pushed together). */
export const zoneSeats = (tables: Table[], z: Zone) => tables.filter(t => tableZone(t) === z).reduce((a, t) => a + tMax(t), 0);

/**
 * Picks the tables for a guest who chose an area: the closest fit, preferring one table over joined ones,
 * putting guests alone on the solo seats first and keeping those seats free for them otherwise.
 * Returns null when nothing in the area is free.
 */
export function allocate(z: Zone, pax: number, all: Table[], day: Slot[], start: number, dur: number): Table[] | null {
  const free = new Set(freeTables(day, all, start, dur).map(t => t.id));
  const area = all.filter(t => tableZone(t) === z);
  let ok = seatings(area, pax).filter(run => run.every(t => free.has(t.id)));
  // Booked tables can block every usual fit: push together the tables still free in the area instead.
  if (!ok.length) ok = merges(area.filter(t => free.has(t.id)), pax);
  if (!ok.length) return null;
  const score = (run: Table[]) => {
    const waste = run.reduce((a, t) => a + t.seats, 0) - pax;
    const solo = run.filter(t => t.solo).length;
    // A step that moves both across and up/down jumps between two lines of seats: keep a group in one straight line when possible.
    const bends = run.slice(1).filter((t, i) => Math.abs(t.x - run[i].x) > 1 && Math.abs(t.y - run[i].y) > 1).length;
    return Math.abs(waste) * 10 + (run.length - 1) * 3 + (pax === 1 ? (solo ? 0 : 5) : solo * 2) + bends * 5;
  };
  return ok.sort((a, b) => score(a) - score(b) || a[0].label.localeCompare(b[0].label, undefined, { numeric: true }))[0];
}
