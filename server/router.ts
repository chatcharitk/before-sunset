// All API routes. Deployed as one Vercel Function (api/index.ts) and mounted by Vite in dev.
import type { Booking, Capacity, Settings, Table, Zone } from '../shared/types.js';
import {
  BUFFER, GUEST_DAYS, GUEST_LEAD_MIN, GUEST_SLOTS, STAY, ZONES, addDays, allocate, checkBooking, isHoliday, live,
  minSpendFor, peakIn, tableNames, tableZone, venueNow, zoneFits, zoneMax, guestCanChange,
} from '../shared/rules.js';
import { bookingPatch, dayLayoutBody, guestBookingBody, layoutUpdateBody, loginBody, newLayoutBody, settingsBody, staffBookingBody } from '../shared/schemas.js';
import { checkPassword, clearCookie, isStaff, requireStaff, sessionCookie } from './auth.js';
import { BOOKING_COLS, dayBookings, dayLayout, db, getSettings, lockDate, nextBookingNo, rateLimit, tx } from './db.js';
import { eventFor, notify } from './mail.js';
import { currentGuest, guestRoutes, rememberDetails, requireGuest } from './guest.js';
import { HttpError, body, clientIp, json } from './http.js';

type Handler = (req: Request, params: string[], url: URL) => Promise<Response>;

/** Online (guest) booking is off unless ONLINE_BOOKING=on is set in the environment. */
const onlineBooking = () => process.env.ONLINE_BOOKING === 'on';
const requireOnline = () => { if (!onlineBooking()) throw new HttpError(403, 'ยังไม่เปิดรับจองออนไลน์ กรุณาติดต่อร้าน', 'offline'); };
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Can some area seat `pax` with tables free for [start, start + STAY)? */
function seatable(day: Booking[], tables: Table[], start: number, pax: number, s: Settings) {
  return ZONES.some(z => pax <= zoneMax(s, z) && allocate(z, pax, tables, day, start, STAY) != null);
}

/** Email for a saved booking, with table names from that day's layout. Never throws. */
async function mail(ev: Parameters<typeof notify>[0], b: Booking, s?: Settings) {
  try {
    const [settings, layout] = await Promise.all([s ? Promise.resolve(s) : getSettings(db), dayLayout(db, b.date)]);
    await notify(ev, b, settings, tableNames(b.tables, layout.tables, ' + '));
  } catch (e) { console.error('notify failed', e); }
}

/** `?excl=<booking no>` on the availability calls: leave the guest's own booking out while they change it. */
async function ownExcl(req: Request, url: URL) {
  const no = url.searchParams.get('excl');
  if (!no) return '';
  const me = await currentGuest(req);
  if (!me) return '';
  const r = await db.query<{ id: string }>(`select id from bookings where id = $1 and guest_id = $2`, [no, me.id]);
  return r[0]?.id || '';
}

/** A booking as its guest sees it on "My bookings" (no internal table ids). */
function guestView(b: Booking, tables: Table[]) {
  const { today, now } = venueNow();
  const t = tables.find(x => x.id === b.tables[0]);
  const sp = b.phone.indexOf(' ');
  return {
    no: b.no, date: b.date, time: b.start, dur: b.dur, pax: b.pax, status: b.status, zone: t ? tableZone(t) : null,
    minSpend: b.minSpend, paid: !!b.deposit, canChange: guestCanChange(b, today, now),
    name: b.name, cc: sp > 0 ? b.phone.slice(0, sp) : '+66', phone: sp > 0 ? b.phone.slice(sp + 1) : b.phone, email: b.email || '',
    contact: b.contactVia || 'LINE', note: b.note, diets: b.diets, spice: b.spice || '',
  };
}

/** Reasons a guest booking can't go ahead at date/time; throws the guest-facing error. Returns the tables and Minimum Spending. */
function placeGuest(g: { date: string; time: number; pax: number; zone: Zone }, day: Booking[], tables: Table[], capacity: Capacity, s: Settings) {
  if (peakIn(day, g.time, g.time + STAY) + g.pax > capacity.total) throw new HttpError(409, 'ขออภัย เวลานี้เต็มแล้ว กรุณาเลือกเวลาอื่น', 'time-full');
  const minSpend = minSpendFor(s, g.zone, g.pax, g.date);
  if (minSpend == null) throw new HttpError(409, 'กลุ่มขนาดนี้กรุณาติดต่อร้านทาง LINE', 'group');
  const picked = allocate(g.zone, g.pax, tables, day, g.time, STAY);
  if (!picked) throw new HttpError(409, 'ขออภัย โซนนี้เต็มแล้วในเวลานี้ กรุณาเลือกโซนหรือเวลาอื่น', 'area-full');
  return { picked, minSpend };
}

const routes: [string, RegExp, Handler][] = [
  // ---------- session ----------
  ['GET', /^session$/, async req => json({ staff: isStaff(req) })],
  ['POST', /^login$/, async req => {
    await rateLimit('login:' + clientIp(req), 10, 15 * 60);
    const { password } = await body(req, loginBody);
    if (!checkPassword(password)) throw new HttpError(401, 'รหัสผ่านไม่ถูกต้อง');
    return json({ staff: true }, 200, { 'set-cookie': sessionCookie(req) });
  }],
  ['POST', /^logout$/, async req => json({ staff: false }, 200, { 'set-cookie': clearCookie(req) })],

  // ---------- public (guest booking page) ----------
  ['GET', /^public\/config$/, async () => json({ online: onlineBooking() })],
  ...guestRoutes(requireOnline),
  ['GET', /^public\/availability$/, async (req, _p, url) => {
    requireOnline();
    const date = url.searchParams.get('date') || '', pax = Number(url.searchParams.get('pax'));
    if (!DATE.test(date) || !Number.isInteger(pax) || pax < 1) throw new HttpError(400, 'invalid date or pax');
    const { today, now } = venueNow();
    const open = date >= today && date < addDays(today, GUEST_DAYS);
    if (!open) return json({ date, slots: GUEST_SLOTS.map(t => ({ time: t, ok: false })), fits: true });
    const [all, { capacity, tables }, s, excl] = await Promise.all([dayBookings(db, date), dayLayout(db, date), getSettings(db), ownExcl(req, url)]);
    const day = all.filter(b => b.id !== excl);
    const slots = GUEST_SLOTS.map(t => ({ time: t, ok: !(date === today && t <= now + GUEST_LEAD_MIN) && peakIn(day, t, t + STAY) + pax <= capacity.total && seatable(day, tables, t, pax, s) }));
    // Can any area ever seat this party online? If not, the page asks the guest to contact the restaurant instead of showing "full".
    const fits = ZONES.some(z => pax <= zoneMax(s, z) && zoneFits(tables, z, pax));
    return json({ date, slots, fits });
  }],
  // Areas for the guest: the plan (tables without any booking details) and, per area, whether the party fits at that time.
  ['GET', /^public\/areas$/, async (req, _p, url) => {
    requireOnline();
    const date = url.searchParams.get('date') || '', time = Number(url.searchParams.get('time')), pax = Number(url.searchParams.get('pax'));
    if (!DATE.test(date) || !GUEST_SLOTS.includes(time) || !Number.isInteger(pax) || pax < 1) throw new HttpError(400, 'invalid date, time or pax');
    const [all, { tables }, s, excl] = await Promise.all([dayBookings(db, date), dayLayout(db, date), getSettings(db), ownExcl(req, url)]);
    const day = all.filter(b => b.id !== excl);
    const areas = ZONES.map(z => {
      const max = zoneMax(s, z), price = minSpendFor(s, z, pax, date);
      // Reason as a code; the guest page words it in the guest's language.
      // Smallest party the area can seat (e.g. 2 where there are no single seats).
      const min = Array.from({ length: max }, (_, i) => i + 1).find(n => zoneFits(tables, z, n)) ?? 0;
      const why = pax > max ? 'max' : min && pax < min ? 'min' : !zoneFits(tables, z, pax) ? 'size'
        : allocate(z, pax, tables, day, time, STAY) == null ? 'full' : null;
      return { zone: z, ok: !why, why, min, max, price: why ? null : price };
    });
    return json({
      tables: tables.map(t => ({ id: t.id, label: t.label, floor: t.floor, x: t.x, y: t.y, seats: t.seats, shape: t.shape, chairs: t.chairs, rot: t.rot, zone: tableZone(t) })),
      areas,
      holiday: isHoliday(s, date),
    });
  }],
  ['POST', /^public\/bookings$/, async req => {
    requireOnline();
    const me = await requireGuest(req);
    const g = await body(req, guestBookingBody);
    await rateLimit('guest:' + clientIp(req), 8, 60 * 60);
    const { today, now } = venueNow();
    if (g.date < today || g.date >= addDays(today, GUEST_DAYS)) throw new HttpError(400, 'วันที่นี้ไม่เปิดรับจองออนไลน์', 'date');
    if (g.date === today && g.time <= now + GUEST_LEAD_MIN) throw new HttpError(400, 'เวลานี้ผ่านไปแล้ว กรุณาเลือกเวลาอื่น', 'past');
    const note = [g.occasion !== 'ไม่มี' ? g.occasion : '', g.note].filter(Boolean).join(' · ');
    const s = await getSettings(db);
    const b = await tx(async q => {
      await lockDate(q, g.date);
      const [day, { capacity, tables }] = await Promise.all([dayBookings(q, g.date), dayLayout(q, g.date)]);
      const { picked, minSpend } = placeGuest(g, day, tables, capacity, s);
      // No Minimum Spending: confirmed straight away. Otherwise reserved until the guest pays.
      const status = minSpend > 0 ? 'pending' : 'confirmed';
      const no = await nextBookingNo(q, g.date);
      const [row] = await q.query<Booking>(
        `insert into bookings (id, date, name, pax, start_min, dur, channel, phone, email, contact_via, note, tables, status, min_spend, diets, spice, guest_id)
         values ($1,$2,$3,$4,$5,$6,'Online',$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) returning ${BOOKING_COLS}`,
        [no, g.date, `${g.first} ${g.last}`.trim(), g.pax, g.time, STAY, `${g.cc} ${g.phone}`, g.email || null, g.contact, note, picked.map(t => t.id), status, minSpend || null, g.diets, g.spice || null, me.id]);
      return row;
    });
    await rememberDetails(me.id, g).catch(e => console.error('remember details failed', e));
    await mail('created', b, s);
    return json({ no: b.no, date: b.date, time: b.start, pax: b.pax, minSpend: b.minSpend, status: b.status }, 201);
  }],

  // ---------- guest: my bookings ----------
  ['GET', /^public\/my-bookings$/, async req => {
    const me = await requireGuest(req);
    const rows = await db.query<Booking>(`select ${BOOKING_COLS} from bookings where guest_id = $1 and date >= $2 order by date desc, start_min desc limit 40`,
      [me.id, addDays(venueNow().today, -60)]);
    const layouts = new Map<string, Table[]>();
    for (const d of new Set(rows.map(b => b.date))) layouts.set(d, (await dayLayout(db, d)).tables);
    return json({ bookings: rows.map(b => guestView(b, layouts.get(b.date) || [])) });
  }],
  ['PUT', /^public\/my-bookings\/([\w-]+)$/, async (req, [no]) => {
    requireOnline();
    const me = await requireGuest(req);
    const g = await body(req, guestBookingBody);
    await rateLimit('guest-change:' + me.id, 20, 60 * 60);
    const { today, now } = venueNow();
    if (g.date < today || g.date >= addDays(today, GUEST_DAYS)) throw new HttpError(400, 'วันที่นี้ไม่เปิดรับจองออนไลน์', 'date');
    if (g.date === today && g.time <= now + GUEST_LEAD_MIN) throw new HttpError(400, 'เวลานี้ผ่านไปแล้ว กรุณาเลือกเวลาอื่น', 'past');
    const note = [g.occasion !== 'ไม่มี' ? g.occasion : '', g.note].filter(Boolean).join(' · ');
    const s = await getSettings(db);
    const b = await tx(async q => {
      const [peek] = await q.query<{ date: string }>(`select date::text as date from bookings where id = $1 and guest_id = $2`, [no, me.id]);
      if (!peek) throw new HttpError(404, 'ไม่พบการจองนี้', 'not-found');
      // Lock both days in a fixed order (the same as staff edits) before touching the row.
      for (const d of [...new Set([peek.date, g.date])].sort()) await lockDate(q, d);
      const [cur] = await q.query<Booking>(`select ${BOOKING_COLS} from bookings where id = $1 and guest_id = $2 for update`, [no, me.id]);
      if (!cur || !guestCanChange(cur, today, now)) throw new HttpError(409, 'การจองนี้แก้ไขออนไลน์ไม่ได้แล้ว กรุณาติดต่อร้านทาง LINE', 'locked');
      const [all, { capacity, tables }] = await Promise.all([dayBookings(q, g.date), dayLayout(q, g.date)]);
      const { picked, minSpend } = placeGuest(g, all.filter(x => x.id !== cur.id), tables, capacity, s);
      const status = minSpend > 0 ? 'pending' : 'confirmed';
      const [row] = await q.query<Booking>(
        `update bookings set date = $2, pax = $3, start_min = $4, dur = $5, name = $6, phone = $7, email = $8, contact_via = $9, note = $10,
           tables = $11, status = $12, min_spend = $13, diets = $14, spice = $15, updated_at = now() where id = $1 returning ${BOOKING_COLS}`,
        [cur.id, g.date, g.pax, g.time, STAY, `${g.first} ${g.last}`.trim(), `${g.cc} ${g.phone}`, g.email || null, g.contact, note,
          picked.map(t => t.id), status, minSpend || null, g.diets, g.spice || null]);
      return row;
    });
    await rememberDetails(me.id, g).catch(e => console.error('remember details failed', e));
    await mail('changed', b, s);
    return json({ no: b.no, date: b.date, time: b.start, pax: b.pax, minSpend: b.minSpend, status: b.status });
  }],
  ['POST', /^public\/my-bookings\/([\w-]+)\/cancel$/, async (req, [no]) => {
    const me = await requireGuest(req);
    const { today, now } = venueNow();
    const b = await tx(async q => {
      const [cur] = await q.query<Booking>(`select ${BOOKING_COLS} from bookings where id = $1 and guest_id = $2 for update`, [no, me.id]);
      if (!cur) throw new HttpError(404, 'ไม่พบการจองนี้', 'not-found');
      if (!guestCanChange(cur, today, now)) throw new HttpError(409, 'การจองนี้ยกเลิกออนไลน์ไม่ได้แล้ว กรุณาติดต่อร้านทาง LINE', 'locked');
      const [row] = await q.query<Booking>(`update bookings set status = 'cancelled', tables = '{}', updated_at = now() where id = $1 returning ${BOOKING_COLS}`, [cur.id]);
      return row;
    });
    await mail('cancelled', b);
    return json({ ok: true });
  }],

  // ---------- staff ----------
  ['GET', /^bookings$/, async (req, _p, url) => {
    requireStaff(req);
    const from = url.searchParams.get('from') || '', to = url.searchParams.get('to') || '';
    if (!DATE.test(from) || !DATE.test(to)) throw new HttpError(400, 'from/to required');
    const rows = await db.query<Booking>(`select ${BOOKING_COLS} from bookings where date between $1 and $2 order by date, start_min`, [from, to]);
    return json({ bookings: rows });
  }],
  ['GET', /^bookings\/pending$/, async req => {
    requireStaff(req);
    const rows = await db.query<Booking>(`select ${BOOKING_COLS} from bookings where status = 'pending' and date >= $1 order by date, start_min`, [venueNow().today]);
    return json({ bookings: rows });
  }],
  ['POST', /^bookings$/, async req => {
    requireStaff(req);
    const f = await body(req, staffBookingBody);
    const tables = f.tables || [];
    const b = await tx(async q => {
      await lockDate(q, f.date);
      const [day, layout] = await Promise.all([dayBookings(q, f.date), dayLayout(q, f.date)]);
      const after = peakIn(day, f.start, f.start + f.dur) + f.pax;
      if (after > layout.capacity.total) throw new HttpError(409, `การจองนี้จะเกินเพดาน ${layout.capacity.total} คน (${after} คน)`);
      if (tables.length) {
        const err = checkBooking({ id: '', start: f.start, dur: f.dur, pax: f.pax, status: 'confirmed', tables }, day, { cap: layout.capacity, tables: layout.tables });
        if (err) throw new HttpError(409, err);
      }
      const no = await nextBookingNo(q, f.date);
      const [row] = await q.query<Booking>(
        `insert into bookings (id, date, name, pax, start_min, dur, channel, phone, note, email, status, tables, min_spend)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning ${BOOKING_COLS}`,
        [no, f.date, f.name, f.pax, f.start, f.dur, f.channel, f.phone || '—', f.note, f.email || null, f.status || 'confirmed', tables, f.minSpend ?? null]);
      return row;
    });
    if (b.status !== 'seated') await mail('created', b);
    return json({ booking: b }, 201);
  }],
  ['PATCH', /^bookings\/([\w-]+)$/, async (req, [id]) => {
    requireStaff(req);
    const p = await body(req, bookingPatch);
    const found = await db.query<{ date: string }>(`select date::text as date from bookings where id = $1`, [id]);
    if (!found.length) throw new HttpError(404, 'ไม่พบการจองนี้');
    const from = found[0].date, to = p.date ?? from;
    const b = await tx(async q => {
      for (const d of [...new Set([from, to])].sort()) await lockDate(q, d); // fixed order: no deadlocks
      const cur = (await dayBookings(q, from)).find(x => x.id === id);
      if (!cur) throw new HttpError(409, 'การจองนี้เพิ่งถูกแก้ไข กรุณาลองใหม่');
      const moved = to !== from;
      // A booking moved to another day loses its tables: that day may use a different layout.
      const { deposit, ...rest } = p;
      const nb: Booking = { ...cur, ...rest, date: to, ...(moved ? { tables: [] as string[] } : {}) };
      if (deposit !== undefined) nb.deposit = deposit ? { ...deposit, at: venueNow().today } : null;
      if (nb.email === '') nb.email = null;
      if (nb.status === 'noshow' || nb.status === 'cancelled') nb.tables = [];
      // Seating / settling a party reflects what happened on the floor, so it is never blocked.
      const floorEvent = p.status === 'seated' || p.status === 'done';
      const affects = moved || !live(cur) || ['start', 'dur', 'tables', 'pax'].some(k => k in p);
      delete (nb as { allowTight?: boolean }).allowTight;
      if (live(nb) && affects && !floorEvent) {
        const [day, layout] = await Promise.all([dayBookings(q, to), dayLayout(q, to)]);
        const err = checkBooking(nb, day, { cap: layout.capacity, tables: layout.tables, buffer: p.allowTight ? 0 : BUFFER });
        if (err) throw new HttpError(409, err);
      }
      const [row] = await q.query<Booking>(
        `update bookings set date = $2, start_min = $3, dur = $4, tables = $5, status = $6, name = $7, pax = $8, phone = $9, note = $10,
           channel = $11, email = $12, min_spend = $13, deposit = $14, diets = $15, spice = $16, updated_at = now() where id = $1 returning ${BOOKING_COLS}`,
        [id, nb.date, nb.start, nb.dur, nb.tables, nb.status, nb.name, nb.pax, nb.phone, nb.note, nb.channel, nb.email, nb.minSpend,
          nb.deposit ? JSON.stringify(nb.deposit) : null, nb.diets, nb.spice]);
      return { before: cur, row };
    });
    const ev = eventFor(b.before, b.row);
    if (ev) await mail(ev, b.row);
    return json({ booking: b.row });
  }],
  ['GET', /^history$/, async (req, _p, url) => {
    requireStaff(req);
    const range = url.searchParams.get('range') || 'past', status = url.searchParams.get('status') || 'all';
    const q = (url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 80).replace(/[\\%_]/g, m => '\\' + m);
    const { today } = venueNow();
    const where = `where ($1 = 'all' or ($1 = 'past' and date < $4::date) or ($1 = 'upcoming' and date >= $4::date))
      and ($2 = 'all' or ($2 = 'active' and status in ('confirmed','seated')) or status = $2)
      and ($3 = '' or lower(name || ' ' || phone || ' ' || id) like '%' || $3 || '%')`;
    const params = [range, status, q, today];
    const order = range === 'upcoming' ? 'date asc, start_min asc' : 'date desc, start_min desc';
    const [rows, [stats]] = await Promise.all([
      db.query<Booking>(`select ${BOOKING_COLS} from bookings ${where} order by ${order} limit 150`, params),
      db.query<{ total: number; guests: number; done: number; noshow: number; avg_dur: number | null; top_channel: string | null }>(
        `with f as (select * from bookings ${where})
         select (select count(*) from f)::int as total,
                (select coalesce(sum(pax), 0) from f where status in ('confirmed','seated','done'))::int as guests,
                (select count(*) from f where status = 'done')::int as done,
                (select count(*) from f where status = 'noshow')::int as noshow,
                (select avg(dur) from f where status = 'done')::float as avg_dur,
                (select channel from f group by channel order by count(*) desc limit 1) as top_channel`, params),
    ]);
    return json({ rows, stats });
  }],

  // ---------- settings ----------
  ['GET', /^settings$/, async req => {
    requireStaff(req);
    return json({ settings: await getSettings(db) });
  }],
  ['PUT', /^settings$/, async req => {
    requireStaff(req);
    const s = await body(req, settingsBody);
    await db.query(`insert into settings (key, value) values ('main', $1) on conflict (key) do update set value = excluded.value, updated_at = now()`, [JSON.stringify(s)]);
    return json({ settings: s });
  }],

  // ---------- layouts ----------
  ['GET', /^layouts$/, async req => {
    requireStaff(req);
    const [layouts, days] = await Promise.all([
      db.query<{ id: string; name: string; tables: unknown; capacity: unknown }>(`select id, name, tables, capacity from layouts order by created_at`),
      db.query<{ date: string; layout_id: string }>(`select date::text as date, layout_id from day_layouts`),
    ]);
    return json({
      layouts: Object.fromEntries(layouts.map(l => [l.id, { name: l.name, tables: l.tables, capacity: l.capacity }])),
      dayLayout: Object.fromEntries(days.map(d => [d.date, d.layout_id])),
    });
  }],
  ['PUT', /^layouts\/([\w-]+)$/, async (req, [id]) => {
    requireStaff(req);
    const { name, tables, capacity } = await body(req, layoutUpdateBody);
    const r = await db.query(`update layouts set name = $2, tables = $3, capacity = $4, updated_at = now() where id = $1 returning id`,
      [id, name, JSON.stringify(tables), JSON.stringify(capacity)]);
    if (!r.length) throw new HttpError(404, 'ไม่พบผังนี้');
    return json({ ok: true });
  }],
  ['DELETE', /^layouts\/([\w-]+)$/, async (req, [id]) => {
    requireStaff(req);
    if (id === 'daily') throw new HttpError(400, 'ลบผังหลักไม่ได้');
    // day_layouts rows cascade, so those days fall back to the daily layout.
    const r = await db.query(`delete from layouts where id = $1 returning id`, [id]);
    if (!r.length) throw new HttpError(404, 'ไม่พบผังนี้');
    return json({ ok: true });
  }],
  ['POST', /^layouts$/, async req => {
    requireStaff(req);
    const { name, tables, capacity, date } = await body(req, newLayoutBody);
    const id = 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await db.query(`insert into layouts (id, name, tables, capacity) values ($1, $2, $3, $4)`, [id, name, JSON.stringify(tables), JSON.stringify(capacity)]);
    if (date) await db.query(`insert into day_layouts (date, layout_id) values ($1, $2) on conflict (date) do update set layout_id = excluded.layout_id`, [date, id]);
    return json({ id }, 201);
  }],
  ['PUT', /^day-layouts\/(\d{4}-\d{2}-\d{2})$/, async (req, [date]) => {
    requireStaff(req);
    const { layoutId } = await body(req, dayLayoutBody);
    if (layoutId === 'daily') await db.query(`delete from day_layouts where date = $1`, [date]);
    else {
      const r = await db.query(`insert into day_layouts (date, layout_id) select $1, id from layouts where id = $2
        on conflict (date) do update set layout_id = excluded.layout_id returning date`, [date, layoutId]);
      if (!r.length) throw new HttpError(404, 'ไม่พบผังนี้');
    }
    return json({ ok: true });
  }],
];

export async function handle(req: Request): Promise<Response> {
  const url = new URL(req.url);
  // Vercel rewrites /api/<path> → /api?__path=<path>; locally the path arrives as-is.
  // Whitespace is stripped: the Vercel rewrite can leave a trailing space on the substituted path.
  const path = (url.searchParams.get('__path') ?? url.pathname.replace(/^\/api\/?/, '')).replace(/\s+/g, '').replace(/^\/+|\/+$/g, '');
  try {
    for (const [method, re, h] of routes) {
      const m = path.match(re);
      if (m && req.method === method) return await h(req, m.slice(1), url);
    }
    throw new HttpError(404, `No route: ${req.method} /api/${path}`);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message, code: e.code }, e.status);
    console.error(e);
    return json({ error: 'เกิดข้อผิดพลาดของระบบ กรุณาลองใหม่' }, 500);
  }
}

