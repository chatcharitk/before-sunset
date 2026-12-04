// All API routes. Deployed as one Vercel Function (api/index.ts) and mounted by Vite in dev.
import type { Booking, Capacity, MenuPick, Settings, Table, Zone } from '../shared/types.js';
import {
  BUFFER, GUEST_DAYS, GUEST_LEAD_MIN, guestDayOpen, GUEST_SLOTS, STAY, ZONES, addDays, allocate, checkBooking, eventOn, isHoliday, live,
  menuTotal, menusFor, minSpendFor, peakIn, tableNames, tableZone, venueNow, zoneFits, zoneMax, guestCanChange,
} from '../shared/rules.js';
import { bookingPatch, dayLayoutBody, guestBookingBody, layoutUpdateBody, loginBody, menuPhotoBody, newLayoutBody, settingsBody, slipBody, staffBookingBody } from '../shared/schemas.js';
import { randomBytes } from 'node:crypto';
import { promptpayId, promptpayPayload } from '../shared/promptpay.js';
import { checkPassword, clearCookie, isStaff, requireStaff, sessionCookie } from './auth.js';
import { BOOKING_COLS, dayBookings, dayLayout, db, expireHolds, getSettings, lockDate, nextBookingNo, rateLimit, tx } from './db.js';
import { eventFor, notify } from './mail.js';
import { confirmText, paidNow, pushLine } from './line.js';
import { currentGuest, guestRoutes, rememberDetails, requireGuest } from './guest.js';
import { HttpError, body, clientIp, json } from './http.js';

type Handler = (req: Request, params: string[], url: URL) => Promise<Response>;

/** Online (guest) booking is off unless ONLINE_BOOKING=on is set in the environment. */
const onlineBooking = () => process.env.ONLINE_BOOKING === 'on';
const requireOnline = () => { if (!onlineBooking()) throw new HttpError(403, 'ยังไม่เปิดรับจองออนไลน์ กรุณาติดต่อร้าน', 'offline'); };
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Can some area seat `pax` with tables free for [start, start + dur)? */
function seatable(day: Booking[], tables: Table[], start: number, pax: number, s: Settings, dur = STAY) {
  return ZONES.some(z => pax <= zoneMax(s, z) && allocate(z, pax, tables, day, start, dur) != null);
}

type Event = NonNullable<ReturnType<typeof eventOn>>;
/** Event day: the sitting starting at `time` (400 if none). Other days: `time` must be an online slot. Returns the table time. */
function slotFor(s: Settings, date: string, time: number): { ev: Event | null; dur: number } {
  const ev = eventOn(s, date);
  if (ev) {
    const sit = ev.sittings.find(x => x.start === time);
    if (!sit) throw new HttpError(400, 'กรุณาเลือกรอบที่เปิดจอง', 'sitting');
    return { ev, dur: sit.end - sit.start };
  }
  if (!GUEST_SLOTS.includes(time)) throw new HttpError(400, 'invalid time');
  return { ev: null, dur: STAY };
}

/**
 * The guest's set menus checked against the sitting: menus it serves, one per guest (a sitting with a single course gets it for
 * everyone). Copies names and prices onto the booking, with the area's seat surcharge per set.
 */
function pickMenus(ev: Event, picks: { id: string; qty: number }[] | undefined, pax: number, start: number, zone: Zone): MenuPick[] {
  const served = menusFor(ev.menus, start);
  const extra = ev.surcharge?.[zone] || 0;
  if (served.length === 1 && !picks?.length) picks = [{ id: served[0].id, qty: pax }];
  const out: MenuPick[] = [];
  for (const p of picks || []) {
    const m = served.find(x => x.id === p.id);
    if (!m) throw new HttpError(400, 'เมนูที่เลือกมีการเปลี่ยนแปลง กรุณาเลือกใหม่', 'menu');
    const had = out.find(x => x.id === m.id);
    if (had) had.qty += p.qty; else out.push({ id: m.id, name: m.name, qty: p.qty, price: m.price, deposit: 0, ...(extra ? { extra } : {}) });
  }
  if (out.reduce((a, x) => a + x.qty, 0) !== pax) throw new HttpError(400, `กรุณาเลือกเซ็ตเมนูให้ครบ ${pax} ที่ (ท่านละ 1 เซ็ต)`, 'menu-count');
  return out;
}

/** PromptPay QR payload for a booking's deposit, or null when nothing is due or the restaurant's PromptPay isn't set. */
function payQr(b: Booking, s: Settings) {
  if (b.status !== 'pending' || b.deposit || !b.minSpend || !promptpayId(s.promptpay.id)) return null;
  return promptpayPayload(s.promptpay.id, b.minSpend);
}

/** Email for a saved booking, with table names from that day's layout. Never throws. */
async function mail(ev: Parameters<typeof notify>[0], b: Booking, s?: Settings) {
  try {
    const [settings, layout] = await Promise.all([s ? Promise.resolve(s) : getSettings(db), dayLayout(db, b.date)]);
    await notify(ev, b, settings, tableNames(b.tables, layout.tables, ' + '));
  } catch (e) { console.error('notify failed', e); }
}

/** LINE message to the guest who booked with LINE: their event booking is paid and confirmed. Never throws. */
async function lineConfirm(b: Booking) {
  try {
    const [g] = await db.query<{ lineId: string | null }>(`select g.line_id as "lineId" from bookings b join guests g on g.id = b.guest_id where b.id = $1`, [b.id]);
    if (!g?.lineId) return;
    const [settings, layout] = await Promise.all([getSettings(db), dayLayout(db, b.date)]);
    await pushLine(g.lineId, confirmText(b, settings, layout.tables));
  } catch (e) { console.error('LINE confirm failed', e); }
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
    // Event bookings (set menus, deposit) can't be cancelled (no refunds) and are changed through the restaurant.
    minSpend: b.minSpend, paid: !!b.deposit, canCancel: !b.menu && guestCanChange(b, today, now),
    canChange: !b.menu && guestCanChange(b, today, now),
    menu: b.menu, payBy: b.payBy, slip: !!b.slipAt,
    name: b.name, cc: sp > 0 ? b.phone.slice(0, sp) : '+66', phone: sp > 0 ? b.phone.slice(sp + 1) : b.phone, email: b.email || '',
    contact: b.contactVia || 'LINE', note: b.note, diets: b.diets, spice: b.spice || '',
  };
}

/** Reasons a guest booking can't go ahead at date/time; throws the guest-facing error. Returns the tables and Minimum Spending. */
function placeGuest(g: { date: string; time: number; pax: number; zone: Zone }, dur: number, day: Booking[], tables: Table[], capacity: Capacity, s: Settings) {
  if (peakIn(day, g.time, g.time + dur) + g.pax > capacity.total) throw new HttpError(409, 'ขออภัย เวลานี้เต็มแล้ว กรุณาเลือกเวลาอื่น', 'time-full');
  const minSpend = minSpendFor(s, g.zone, g.pax, g.date);
  if (minSpend == null) throw new HttpError(409, 'กลุ่มขนาดนี้กรุณาติดต่อร้านทาง LINE', 'group');
  const picked = allocate(g.zone, g.pax, tables, day, g.time, dur);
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
  ['GET', /^public\/config$/, async () => {
    // Upcoming event days, for the banner on the guest page.
    const { today } = venueNow();
    const s = await getSettings(db);
    const events = s.holidays.filter(h => h.date >= today && h.date < addDays(today, GUEST_DAYS) && eventOn(s, h.date)).map(h => ({ date: h.date, name: h.name }));
    // Largest party the guest page lets them pick: the biggest area maximum set in Settings.
    return json({ online: onlineBooking(), events, days: s.online, maxPax: Math.max(1, ...ZONES.map(z => zoneMax(s, z))) });
  }],
  ...guestRoutes(requireOnline),
  ['GET', /^public\/availability$/, async (req, _p, url) => {
    requireOnline();
    const date = url.searchParams.get('date') || '', pax = Number(url.searchParams.get('pax'));
    if (!DATE.test(date) || !Number.isInteger(pax) || pax < 1) throw new HttpError(400, 'invalid date or pax');
    const { today, now } = venueNow();
    const s = await getSettings(db);
    if (!guestDayOpen(s, date, today)) return json({ date, slots: GUEST_SLOTS.map(t => ({ time: t, ok: false })), fits: true, event: null, closed: true });
    await expireHolds(db, date);
    const [all, { capacity, tables }, excl] = await Promise.all([dayBookings(db, date), dayLayout(db, date), ownExcl(req, url)]);
    const day = all.filter(b => b.id !== excl);
    const free = (t: number, dur: number) => !(date === today && t <= now + GUEST_LEAD_MIN) && peakIn(day, t, t + dur) + pax <= capacity.total && seatable(day, tables, t, pax, s, dur);
    // Can any area ever seat this party online? If not, the page asks the guest to contact the restaurant instead of showing "full".
    const fits = ZONES.some(z => pax <= zoneMax(s, z) && zoneFits(tables, z, pax));
    // Event day: sittings and set menus instead of the usual half-hourly slots.
    const ev = eventOn(s, date);
    if (ev) {
      const photos = ev.hidePhotos ? [] : await db.query<{ id: string; menu_id: string }>(`select id, menu_id from menu_photos where menu_id = any($1) order by at, id`, [ev.menus.map(m => m.id)]);
      return json({ date, slots: [], fits, event: {
        name: ev.name, detail: ev.detail, payMin: ev.payMin, surcharge: ev.surcharge || {},
        // A sitting without any set menu can't be booked.
        sittings: ev.sittings.map(x => ({ start: x.start, end: x.end, ok: free(x.start, x.end - x.start) && menusFor(ev.menus, x.start).length > 0 })),
        menus: ev.menus.map(m => ({ id: m.id, name: m.name, detail: m.detail, price: m.price, deposit: 0, sittings: m.sittings || [], photos: photos.filter(p => p.menu_id === m.id).map(p => p.id) })),
      } });
    }
    const slots = GUEST_SLOTS.map(t => ({ time: t, ok: free(t, STAY) }));
    return json({ date, slots, fits, event: null });
  }],
  // Areas for the guest: the plan (tables without any booking details) and, per area, whether the party fits at that time.
  ['GET', /^public\/areas$/, async (req, _p, url) => {
    requireOnline();
    const date = url.searchParams.get('date') || '', time = Number(url.searchParams.get('time')), pax = Number(url.searchParams.get('pax'));
    if (!DATE.test(date) || !Number.isInteger(time) || !Number.isInteger(pax) || pax < 1) throw new HttpError(400, 'invalid date, time or pax');
    await expireHolds(db, date);
    const [all, { tables }, s, excl] = await Promise.all([dayBookings(db, date), dayLayout(db, date), getSettings(db), ownExcl(req, url)]);
    if (!guestDayOpen(s, date, venueNow().today)) throw new HttpError(400, 'วันที่นี้ไม่เปิดรับจองออนไลน์', 'date');
    const { ev, dur } = slotFor(s, date, time);
    const day = all.filter(b => b.id !== excl);
    const areas = ZONES.map(z => {
      // Event days: the set-menu deposit replaces the area's Minimum Spending.
      const max = zoneMax(s, z), price = ev ? 0 : minSpendFor(s, z, pax, date);
      // Reason as a code; the guest page words it in the guest's language.
      // Smallest party the area can seat (e.g. 2 where there are no single seats).
      const min = Array.from({ length: max }, (_, i) => i + 1).find(n => zoneFits(tables, z, n)) ?? 0;
      const why = pax > max ? 'max' : min && pax < min ? 'min' : !zoneFits(tables, z, pax) ? 'size'
        : allocate(z, pax, tables, day, time, dur) == null ? 'full' : null;
      return { zone: z, ok: !why, why, min, max, price: why ? null : price, extra: ev?.surcharge?.[z] || 0 };
    });
    return json({
      tables: tables.map(t => ({ id: t.id, label: t.label, floor: t.floor, x: t.x, y: t.y, seats: t.seats, shape: t.shape, chairs: t.chairs, rot: t.rot, zone: tableZone(t) })),
      areas,
      holiday: isHoliday(s, date),
      event: !!ev,
    });
  }],
  ['POST', /^public\/bookings$/, async req => {
    requireOnline();
    const me = await requireGuest(req);
    const g = await body(req, guestBookingBody);
    await rateLimit('guest:' + clientIp(req), 8, 60 * 60);
    const { today, now } = venueNow();
    if (g.date === today && g.time <= now + GUEST_LEAD_MIN) throw new HttpError(400, 'เวลานี้ผ่านไปแล้ว กรุณาเลือกเวลาอื่น', 'past');
    const note = [g.occasion !== 'ไม่มี' ? g.occasion : '', g.note].filter(Boolean).join(' · ');
    const s = await getSettings(db);
    if (!guestDayOpen(s, g.date, today)) throw new HttpError(400, 'วันที่นี้ไม่เปิดรับจองออนไลน์', 'date');
    const { ev, dur } = slotFor(s, g.date, g.time);
    const menu = ev ? pickMenus(ev, g.menus, g.pax, g.time, g.zone) : null;
    const b = await tx(async q => {
      await lockDate(q, g.date);
      if (ev) await expireHolds(q, g.date);
      const [day, { capacity, tables }] = await Promise.all([dayBookings(q, g.date), dayLayout(q, g.date)]);
      const placed = placeGuest(g, dur, day, tables, capacity, s);
      // Event day: the set menus (with the area's seat surcharge) are due in full, within the event's payment time. Other days: the area's Minimum Spending.
      const due = menu ? menuTotal(menu) : placed.minSpend; // event days: the set menus in full
      // Nothing to pay: confirmed straight away. Otherwise reserved until the guest pays.
      const status = due > 0 ? 'pending' : 'confirmed';
      const payMin = ev && due > 0 ? ev.payMin : null;
      const no = await nextBookingNo(q, g.date);
      const [row] = await q.query<Booking>(
        `insert into bookings (id, date, name, pax, start_min, dur, channel, phone, email, contact_via, note, tables, status, min_spend, diets, spice, guest_id, menu, pay_by)
         values ($1,$2,$3,$4,$5,$6,'Online',$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,
           case when $18::int is null then null else now() + make_interval(mins => $18::int) end) returning ${BOOKING_COLS}`,
        [no, g.date, `${g.first} ${g.last}`.trim(), g.pax, g.time, dur, `${g.cc} ${g.phone}`, g.email || null, g.contact, note, placed.picked.map(t => t.id), status, due || null, g.diets, g.spice || null, me.id,
          menu ? JSON.stringify(menu) : null, payMin]);
      return row;
    });
    await rememberDetails(me.id, g).catch(e => console.error('remember details failed', e));
    await mail('created', b, s);
    return json({ no: b.no, date: b.date, time: b.start, dur: b.dur, pax: b.pax, minSpend: b.minSpend, status: b.status, payBy: b.payBy }, 201);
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
    if (g.date === today && g.time <= now + GUEST_LEAD_MIN) throw new HttpError(400, 'เวลานี้ผ่านไปแล้ว กรุณาเลือกเวลาอื่น', 'past');
    const note = [g.occasion !== 'ไม่มี' ? g.occasion : '', g.note].filter(Boolean).join(' · ');
    const s = await getSettings(db);
    if (!guestDayOpen(s, g.date, today)) throw new HttpError(400, 'วันที่นี้ไม่เปิดรับจองออนไลน์', 'date');
    // An event day has its own sittings, set menus and deposit: book it afresh instead of moving a booking onto it.
    if (slotFor(s, g.date, g.time).ev) throw new HttpError(409, 'วันที่นี้เป็นงานพิเศษ กรุณายกเลิกการจองเดิมแล้วจองรอบพิเศษใหม่', 'event');
    const b = await tx(async q => {
      const [peek] = await q.query<{ date: string }>(`select date::text as date from bookings where id = $1 and guest_id = $2`, [no, me.id]);
      if (!peek) throw new HttpError(404, 'ไม่พบการจองนี้', 'not-found');
      // Lock both days in a fixed order (the same as staff edits) before touching the row.
      for (const d of [...new Set([peek.date, g.date])].sort()) await lockDate(q, d);
      const [cur] = await q.query<Booking>(`select ${BOOKING_COLS} from bookings where id = $1 and guest_id = $2 for update`, [no, me.id]);
      if (!cur || cur.menu || !guestCanChange(cur, today, now)) throw new HttpError(409, 'การจองนี้แก้ไขออนไลน์ไม่ได้แล้ว กรุณาติดต่อร้านทาง LINE', 'locked');
      const [all, { capacity, tables }] = await Promise.all([dayBookings(q, g.date), dayLayout(q, g.date)]);
      const { picked, minSpend } = placeGuest(g, STAY, all.filter(x => x.id !== cur.id), tables, capacity, s);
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
      if (cur.menu || !guestCanChange(cur, today, now)) throw new HttpError(409, 'การจองนี้ยกเลิกออนไลน์ไม่ได้แล้ว กรุณาติดต่อร้านทาง LINE', 'locked');
      const [row] = await q.query<Booking>(`update bookings set status = 'cancelled', tables = '{}', updated_at = now() where id = $1 returning ${BOOKING_COLS}`, [cur.id]);
      return row;
    });
    await mail('cancelled', b);
    return json({ ok: true });
  }],
  // Deposit for an event booking: amount, deadline, PromptPay QR and whether a slip was sent.
  ['GET', /^public\/my-bookings\/([\w-]+)\/pay$/, async (req, [no]) => {
    const me = await requireGuest(req);
    const [peek] = await db.query<{ date: string }>(`select date::text as date from bookings where id = $1 and guest_id = $2`, [no, me.id]);
    if (!peek) throw new HttpError(404, 'ไม่พบการจองนี้', 'not-found');
    await expireHolds(db, peek.date);
    const [[b], s] = await Promise.all([db.query<Booking>(`select ${BOOKING_COLS} from bookings where id = $1`, [no]), getSettings(db)]);
    return json({
      no: b.no, date: b.date, time: b.start, dur: b.dur, pax: b.pax, status: b.status, due: b.minSpend, paid: !!b.deposit,
      payBy: b.payBy, slip: !!b.slipAt, menu: b.menu, qr: payQr(b, s), payee: s.promptpay.name,
    });
  }],
  ['POST', /^public\/my-bookings\/([\w-]+)\/slip$/, async (req, [no]) => {
    const me = await requireGuest(req);
    const { image } = await body(req, slipBody);
    await rateLimit('slip:' + me.id, 10, 60 * 60);
    await tx(async q => {
      const [cur] = await q.query<Booking>(`select ${BOOKING_COLS} from bookings where id = $1 and guest_id = $2 for update`, [no, me.id]);
      if (!cur) throw new HttpError(404, 'ไม่พบการจองนี้', 'not-found');
      if (cur.status !== 'pending' || cur.deposit) throw new HttpError(409, 'การจองนี้ไม่ได้รอชำระแล้ว', 'not-due');
      if (cur.payBy && !cur.slipAt && new Date(cur.payBy).getTime() < Date.now()) throw new HttpError(409, 'หมดเวลาชำระเงินแล้ว กรุณาติดต่อร้านทาง LINE', 'expired');
      await q.query(`insert into slips (booking_id, image) values ($1, $2) on conflict (booking_id) do update set image = excluded.image, at = now()`, [cur.id, image]);
      await q.query(`update bookings set slip_at = now(), updated_at = now() where id = $1`, [cur.id]);
    });
    return json({ ok: true });
  }],

  // Set menu photo (public: guests see it on the booking page). Ids are random and photos never change, so it caches for good.
  ['GET', /^public\/photos\/([\w-]+)$/, async (_req, [id]) => {
    const [p] = await db.query<{ ct: string; data: string }>(`select ct, data from menu_photos where id = $1`, [id]);
    if (!p) throw new HttpError(404, 'not found');
    return new Response(Buffer.from(p.data, 'base64'), { headers: { 'content-type': p.ct, 'cache-control': 'public, max-age=31536000, immutable' } });
  }],

  // ---------- staff ----------
  ['GET', /^menu-photos$/, async (req, _p, url) => {
    requireStaff(req);
    const ids = (url.searchParams.get('menus') || '').split(',').filter(Boolean).slice(0, 50);
    const rows = await db.query<{ id: string; menuId: string }>(`select id, menu_id as "menuId" from menu_photos where menu_id = any($1) order by at, id`, [ids]);
    return json({ photos: rows });
  }],
  ['POST', /^menu-photos$/, async req => {
    requireStaff(req);
    const { menuId, image } = await body(req, menuPhotoBody);
    const [{ n }] = await db.query<{ n: number }>(`select count(*)::int as n from menu_photos where menu_id = $1`, [menuId]);
    if (n >= 20) throw new HttpError(409, 'เซ็ตละไม่เกิน 20 รูป');
    const [, ct, data] = image.match(/^data:(image\/\w+);base64,(.+)$/)!;
    const id = 'p_' + randomBytes(9).toString('base64url');
    await db.query(`insert into menu_photos (id, menu_id, ct, data) values ($1, $2, $3, $4)`, [id, menuId, ct, data]);
    return json({ id, menuId }, 201);
  }],
  ['DELETE', /^menu-photos\/([\w-]+)$/, async (req, [id]) => {
    requireStaff(req);
    await db.query(`delete from menu_photos where id = $1`, [id]);
    return json({ ok: true });
  }],
  ['GET', /^bookings$/, async (req, _p, url) => {
    requireStaff(req);
    const from = url.searchParams.get('from') || '', to = url.searchParams.get('to') || '';
    if (!DATE.test(from) || !DATE.test(to)) throw new HttpError(400, 'from/to required');
    await expireHolds(db);
    const rows = await db.query<Booking>(`select ${BOOKING_COLS} from bookings where date between $1 and $2 order by date, start_min`, [from, to]);
    return json({ bookings: rows });
  }],
  ['GET', /^bookings\/pending$/, async req => {
    requireStaff(req);
    await expireHolds(db);
    const rows = await db.query<Booking>(`select ${BOOKING_COLS} from bookings where status = 'pending' and date >= $1 order by date, start_min`, [venueNow().today]);
    return json({ bookings: rows });
  }],
  ['GET', /^bookings\/([\w-]+)\/slip$/, async (req, [id]) => {
    requireStaff(req);
    const [r] = await db.query<{ image: string; at: string }>(`select image, at from slips where booking_id = $1`, [id]);
    if (!r) throw new HttpError(404, 'ยังไม่มีสลิป');
    return json(r);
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
    await Promise.all([ev ? mail(ev, b.row) : null, paidNow(b.before, b.row) ? lineConfirm(b.row) : null]);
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

