import { useSyncExternalStore } from 'react';
import type { DragEvent as RDragEvent, PointerEvent as RPointerEvent } from 'react';
import type { AppState, Mode, Booking, Capacity, Disp, DispKind, FormState, Settings, Status, Table } from './types';
import { STATUS } from './lib/status';
import { api, type BookingPatch } from './api';
import { BUFFER, CLOSE, DEFAULT_CAPACITY, OPEN, STAY, clampDur, checkBooking, guestCurve, live, minSpendFor, peakIn, tableName, tableNames, tableZone } from '../shared/rules';
import { CH, LABW, PX } from './lib/constants';
import { addD, clock, fmtB, fmtD, fmtDur, hm, tickClock } from './lib/time';

type Patch = Partial<AppState> | ((s: AppState) => Partial<AppState>);

const POLL_MS = 30_000;
/** Floor-plan time slider range. */
export const TIME_MIN = OPEN, TIME_MAX = CLOSE - 15;
/** Current time rounded down to the 15-min step, within the slider range. */
const nowSlot = () => Math.min(TIME_MAX, Math.max(TIME_MIN, Math.floor(clock.now / 15) * 15));
const defaultTime = (d: string) => (d === clock.today ? nowSlot() : 1140);

const MODE_KEY = 'ess.mode';
/** This device's last mode; with none saved, Live during service hours. */
function initialMode(): Mode {
  try { const m = localStorage.getItem(MODE_KEY); if (m === 'plan' || m === 'live') return m; } catch { /* storage blocked */ }
  return clock.now >= OPEN && clock.now < CLOSE ? 'live' : 'plan';
}

export const blankForm = (): FormState => ({ channel: 'Phone', name: '', phone: '', pax: 2, date: clock.today, time: 1170, dur: null, note: '', email: '', status: 'confirmed' });

function initialState(): AppState {
  const mode = initialMode();
  return {
    authed: null, ready: false, busy: false, layouts: {}, settings: null, dayLayout: {}, bookings: [],
    mode, screen: mode === 'live' ? 'floor' : 'timeline', date: clock.today, floor: 1, time: defaultTime(clock.today), filter: 'attention', poolQ: '', edit: false, draft: null, draftName: '', draftCap: null, selB: null, selT: null,
    drag: null, dragOver: null, dragging: null, toast: null, newLayoutName: '', histRange: 'past', histStatus: 'all', histQ: '', form: blankForm(),
  };
}

const datesBetween = (from: string, to: string) => { const out: string[] = []; for (let d = from; d <= to; d = addD(d, 1)) out.push(d); return out; };

class Store {
  state: AppState = initialState();
  private listeners = new Set<() => void>();
  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  private pollTimer: ReturnType<typeof setInterval> | undefined;
  private pending = 0; // in-flight booking mutations; polling waits for them
  private loaded = new Set<string>(); // dates whose bookings are in state

  /** DOM + drag bookkeeping that should not trigger renders. */
  rowsEl: HTMLDivElement | null = null;
  floorEl: HTMLDivElement | null = null;
  rowTops: { id: string; top: number; h: number }[] = [];
  dnd: { id: string } | null = null;

  subscribe = (l: () => void) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };
  getState = () => this.state;
  setState = (patch: Patch) => {
    this.state = { ...this.state, ...(typeof patch === 'function' ? patch(this.state) : patch) };
    this.listeners.forEach(l => l());
  };

  say(m: string) {
    this.setState({ toast: m });
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.setState({ toast: null }), 3400);
  }
  private fail(e: unknown) {
    const err = e as { status?: number; message?: string };
    if (err.status === 401) { this.signedOut(); return; }
    this.say(err.message || 'เกิดข้อผิดพลาด');
  }

  // ---------- session + loading ----------
  async start() {
    try {
      const { staff } = await api.session();
      if (staff) await this.signedIn(); else this.setState({ authed: false });
    } catch (e) {
      this.setState({ authed: false }); this.fail(e);
    }
  }
  async login(password: string) {
    await api.login(password);
    await this.signedIn();
  }
  async logout() {
    await api.logout().catch(() => {});
    this.signedOut();
  }
  private async signedIn() {
    this.setState({ authed: true });
    try {
      await Promise.all([this.loadLayouts(), this.ensureWindow(true), this.loadSettings(), this.loadPending()]);
      this.setState({ ready: true });
    } catch (e) { this.fail(e); }
    clearInterval(this.pollTimer);
    this.pollTimer = setInterval(() => this.poll(), POLL_MS);
    window.addEventListener('focus', this.onFocus);
  }
  private signedOut() {
    clearInterval(this.pollTimer);
    window.removeEventListener('focus', this.onFocus);
    this.loaded.clear();
    this.state = { ...initialState(), authed: false };
    this.listeners.forEach(l => l());
  }
  private onFocus = () => { void this.poll(); };

  /** Every upcoming booking still awaiting its Minimum Spending payment (for the Planning payments list). */
  async loadPending() {
    const { bookings } = await api.pendingBookings();
    const ids = new Set(bookings.map(b => b.id));
    this.setState(s => ({ bookings: [...s.bookings.filter(b => !ids.has(b.id)), ...bookings] }));
  }
  /** Upcoming bookings awaiting payment, soonest first. */
  pendingList() {
    return this.state.bookings.filter(b => b.status === 'pending' && b.date >= clock.today).sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  }

  setMode(mode: Mode) {
    if (this.state.edit) { this.say('กรุณาปิดการแก้ไขผังโต๊ะก่อน'); return; }
    try { localStorage.setItem(MODE_KEY, mode); } catch { /* storage blocked */ }
    tickClock();
    if (mode === 'live') this.setState({ mode, screen: 'floor', date: clock.today, time: nowSlot(), selB: null, selT: null });
    else this.setState({ mode, screen: 'timeline', selB: null, selT: null });
    this.refreshWindow();
  }

  private async loadSettings() {
    const { settings } = await api.settings();
    this.setState({ settings });
  }
  async saveSettings(s: Settings) {
    this.setState({ busy: true });
    try {
      const { settings } = await api.saveSettings(s);
      this.setState({ settings });
      this.say('บันทึกการตั้งค่าแล้ว');
      return true;
    } catch (e) { this.fail(e); return false; } finally { this.setState({ busy: false }); }
  }

  private async loadLayouts() {
    const { layouts, dayLayout } = await api.layouts();
    if (!this.state.edit) this.setState({ layouts, dayLayout });
    else this.setState({ dayLayout });
  }

  /** Month shown in the booking form's calendar (its bookings drive the load bars and capacity check). */
  private formRange: [string, string] | null = null;
  showFormMonth(from: string, to: string) {
    this.formRange = [from < clock.today ? clock.today : from, to];
    this.refreshWindow();
  }

  /** Date range the current screen needs. */
  private window(): [string, string] {
    const s = this.state;
    if (s.screen === 'form') return this.formRange && this.formRange[0] <= this.formRange[1] ? this.formRange : [clock.today, addD(clock.today, 13)];
    return [addD(s.date, -3), addD(s.date, 3)];
  }

  /** Loads bookings for the current window (only missing dates unless `force`). */
  async ensureWindow(force = false) {
    const [from, to] = this.window();
    const dates = datesBetween(from, to);
    if (!force && dates.every(d => this.loaded.has(d))) return;
    const { bookings } = await api.bookings(from, to);
    const set = new Set(dates);
    dates.forEach(d => this.loaded.add(d));
    this.setState(s => ({ bookings: [...s.bookings.filter(b => !set.has(b.date)), ...bookings] }));
  }
  private refreshWindow() { this.ensureWindow().catch(e => this.fail(e)); }

  /** Clock tick + background refresh so several devices stay in sync. */
  private async poll() {
    if (tickClock()) {
      // Live follows the clock (and rolls over to the next day after midnight).
      if (this.state.mode === 'live') this.setState({ date: clock.today, time: nowSlot() });
      else this.setState({});
    }
    const s = this.state;
    if (document.hidden || this.pending || s.drag || s.dragging || s.edit) return;
    try {
      await Promise.all([this.ensureWindow(true), this.loadLayouts(), this.loadPending()]);
    } catch (e) { this.fail(e); }
  }

  // ---------- model ----------
  layoutId(date: string) { const id = this.state.dayLayout[date] || 'daily'; return this.state.layouts[id] ? id : 'daily'; }
  tablesFor(date: string): Table[] {
    const s = this.state;
    if (s.edit && s.draft && date === s.date) return s.draft;
    return s.layouts[this.layoutId(date)]?.tables || [];
  }
  /** Capacity in force on a date (the draft's while editing that day's layout). */
  capFor(date: string): Capacity {
    const s = this.state;
    if (s.edit && s.draftCap && date === s.date) return s.draftCap;
    return s.layouts[this.layoutId(date)]?.capacity || DEFAULT_CAPACITY;
  }
  /** Display name of a table on a date, e.g. "1-T8". */
  tname(date: string, id: string) { return tableName(id, this.tablesFor(date)); }
  tnames(date: string, ids: string[], sep = '+') { return tableNames(ids, this.tablesFor(date), sep); }
  check(b: Booking, buffer = BUFFER) { return checkBooking(b, this.day(b.date), { cap: this.capFor(b.date), tables: this.tablesFor(b.date), buffer }); }
  /**
   * Hard rules (overlap, capacity) block; a clash only within the table-reset buffer asks staff to confirm.
   * Returns extra patch fields to send, or null if blocked / not confirmed.
   */
  confirmCheck(nb: Booking): { allowTight?: true } | null {
    const hard = this.check(nb, 0);
    if (hard) { this.say(hard); return null; }
    const soft = this.check(nb);
    if (!soft) return {};
    return window.confirm(`${soft}\n\nโต๊ะจะไม่มีเวลาเตรียม ${BUFFER} นาที — ยืนยันจัดโต๊ะต่อเนื่อง?`) ? { allowTight: true } : null;
  }
  day(date: string) { return this.state.bookings.filter(b => b.date === date); }
  /** Assigned tables that still exist in the day's layout. */
  eff(b: Booking) { const ids = new Set(this.tablesFor(b.date).map(t => t.id)); return b.tables.filter(i => ids.has(i)); }
  seats(b: Booking, tables?: string[]) { const tb = this.tablesFor(b.date); return (tables || this.eff(b)).reduce((a, id) => a + (tb.find(t => t.id === id)?.seats || 0), 0); }
  curve(date: string) { return guestCurve(this.day(date)); }
  peak(date: string, s: number, e: number, excl?: string) { return peakIn(this.day(date), s, e, excl); }
  dayPeak(date: string) {
    const curve = this.curve(date); let pk = 0, pkAt = OPEN;
    curve.forEach((v, i) => { if (v > pk) { pk = v; pkAt = OPEN + i * 15; } });
    return { curve, pk, pkAt };
  }

  disp(b: Booking): Disp {
    const { today, now } = clock;
    const d = (k: DispKind, label: string): Disp => ({ k, label, c: STATUS[k].chipInk, bg: STATUS[k].chipBg });
    if (b.status === 'cancelled') return d('cancelled', 'ยกเลิก');
    if (b.status === 'noshow') return d('noshow', 'ไม่มาตามนัด');
    if (b.status === 'done') return d('done', 'เสร็จแล้ว');
    const isToday = b.date === today;
    if (b.status === 'pending') {
      const e = this.eff(b), where = e.length ? ` · ${this.tnames(b.date, e)}` : ' · ยังไม่มีโต๊ะ';
      return isToday && now > b.start + 15 ? d('late', `มาสาย · รอชำระ${where}`) : d('pending', `สำรองโต๊ะ · รอชำระ${where}`);
    }
    if (b.status === 'seated') return isToday && now > b.start + b.dur ? d('over', `เกินเวลา ${now - b.start - b.dur} นาที`) : d('seated', 'Check in แล้ว');
    const e = this.eff(b);
    if (!e.length) return isToday && now > b.start + 15 ? d('late', 'มาสาย · ยังไม่มีโต๊ะ') : d('needs', 'รอจัดโต๊ะ');
    const st = this.seats(b);
    if (st < b.pax) return d('partial', `${this.tnames(b.date, e)} · ขาดอีก ${b.pax - st} ที่`);
    if (isToday && now > b.start + 15) return d('late', `มาสาย · ${this.tnames(b.date, e)}`);
    return d('confirmed', `ยืนยัน · ${this.tnames(b.date, e)}`);
  }

  /** Display-ready booking fields shared by list, panel and history. */
  dec(b: Booking) {
    const d = this.disp(b), ef = this.eff(b), ch = CH[b.channel];
    return {
      ...b, timeText: `${hm(b.start)}–${hm(b.start + b.dur)}`, chBg: ch.bg, chColor: ch.c, chLabel: ch.l, statusText: d.label, stColor: d.c, stBg: d.bg, durText: fmtDur(b.dur), dateText: fmtD(b.date),
      tablesText: ef.length ? `${this.tnames(b.date, ef, ' + ')} (${this.seats(b)} ที่)` : '—', tablesShort: this.tnames(b.date, b.tables) || '—', whenText: `${fmtD(b.date)} · ${hm(b.start)}–${hm(b.start + b.dur)}`,
      hasDep: !!b.deposit, depShort: b.deposit ? `ชำระแล้ว ${fmtB(b.deposit.amt)}` : '', depText: b.deposit ? `ชำระแล้ว ${fmtB(b.deposit.amt)} · ${b.deposit.method}` : 'ยังไม่ชำระ', depColor: b.deposit ? '#2E5B57' : '#8A877F',
    };
  }

  // ---------- booking mutations (optimistic, confirmed by the API) ----------
  private upsert(b: Booking) {
    this.setState(s => ({ bookings: s.bookings.some(x => x.id === b.id) ? s.bookings.map(x => (x.id === b.id ? b : x)) : [...s.bookings, b] }));
  }
  /** Applies `patch` locally right away, then saves; on rejection reloads the day and shows the server's reason. */
  saveB(id: string, patch: BookingPatch) {
    const before = this.state.bookings.find(b => b.id === id); if (!before) return;
    const { allowTight: _t, ...local } = patch; void _t;
    this.upsert({ ...before, ...local, ...(patch.status === 'noshow' || patch.status === 'cancelled' ? { tables: [] } : {}) });
    this.pending++;
    api.patchBooking(id, patch)
      .then(r => this.upsert(r.booking))
      .catch(e => { this.upsert(before); this.fail(e); this.ensureWindow(true).catch(() => {}); })
      .finally(() => { this.pending--; });
  }

  assign(bid: string, tid: string) {
    const b = this.state.bookings.find(x => x.id === bid); if (!b) return;
    if (!live(b)) { this.say('กรุณากู้คืนการจองก่อน'); return; }
    const e = this.eff(b); if (e.includes(tid)) return;
    const full = e.length && this.seats(b) >= b.pax; const tables = full ? [tid] : [...e, tid];
    const ok = this.confirmCheck({ ...b, tables }); if (!ok) return;
    this.saveB(b.id, { tables, ...ok }); const st = this.seats(b, tables), names = this.tnames(b.date, tables, ' + ');
    this.say(st >= b.pax ? `${b.name} → ${names} · ${hm(b.start)}–${hm(b.start + b.dur)}` : `${b.name} → ${names} · ขาดอีก ${b.pax - st} ที่ — ลากไปวางอีกโต๊ะเพื่อรวมโต๊ะ`);
    this.setState({ selB: b.id });
  }

  /** Save a time/table change if it keeps tables clash-free and the house/floor under capacity. */
  change(id: string, patch: BookingPatch) {
    const b = this.state.bookings.find(x => x.id === id); if (!b) return false;
    const nb = { ...b, ...patch, tables: patch.tables ? patch.tables : this.eff(b) };
    const ok = this.confirmCheck(nb); if (!ok) return false;
    this.saveB(id, { ...patch, ...ok }); return true;
  }

  setStatus(b: Booking, st: Status) {
    const { today, now } = clock;
    const p: BookingPatch = { status: st };
    if (st === 'seated' && b.date === today && now < b.start) p.start = Math.floor(now / 15) * 15;
    if (st === 'done' && b.date === today && now > b.start) p.dur = clampDur(b.start, Math.ceil((now - b.start) / 15) * 15); // settled late: end at closing at most
    if (st === 'confirmed' && !live(b)) {
      const err = this.check({ ...b, status: st, tables: [] });
      if (err) { this.say(err); return; }
    }
    this.saveB(b.id, p);
    this.say({
      seated: `${b.name} Check in แล้ว`,
      done: `${b.name} ชำระเงินแล้ว — โต๊ะว่างตั้งแต่ ${hm(p.dur ? b.start + p.dur : b.start + b.dur)}`,
      noshow: `${b.name} ไม่มาตามนัด — คืน ${b.pax} ที่นั่ง`,
      cancelled: `ยกเลิก ${b.no} แล้ว`,
      confirmed: b.status === 'pending' ? `ยืนยัน ${b.no} แล้ว` : `กู้คืน ${b.no} แล้ว`,
      pending: `${b.no} กลับเป็นสำรองโต๊ะ · รอชำระ`,
    }[st]);
  }

  /** Minimum Spending for a booking from its tables' zone and party size (null when it has no tables or is too large). */
  suggestedMinSpend(b: Pick<Booking, 'date' | 'pax' | 'tables'>) {
    const s = this.state.settings, t = this.tablesFor(b.date).find(x => x.id === b.tables[0]);
    return s && t ? minSpendFor(s, tableZone(t), b.pax, b.date) : null;
  }

  /** Minimum Spending received: record it and confirm a reserved booking. */
  recordPayment(b: Booking, amt: number, method = 'โอนเงิน') {
    this.saveB(b.id, { deposit: { amt, method }, minSpend: b.minSpend ?? amt, ...(b.status === 'pending' ? { status: 'confirmed' as const } : {}) });
    this.say(`${b.name} · รับ${b.menu ? 'ชำระค่าเซ็ตเมนู' : 'ชำระยอดใช้จ่ายขั้นต่ำ'} ${fmtB(amt)} แล้ว`);
  }

  /** Walk-in seated now at a table. */
  /** Seats a walk-in now for `maxDur` minutes at most (up to the table's next booking). */
  async walkIn(tid: string, pax: number, name: string, maxDur = STAY) {
    const date = clock.today, start = Math.max(OPEN, Math.floor(clock.now / 15) * 15), dur = clampDur(start, Math.min(STAY, maxDur));
    const trial = { id: '', no: '', date, name: name || 'Walk-in', pax, start, dur, channel: 'Walk-in', phone: '—', email: null, contactVia: null, note: '', tables: [tid], status: 'seated', deposit: null, minSpend: null, diets: [], spice: null, menu: null, payBy: null, slipAt: null } as Booking;
    const err = this.check(trial); if (err) { this.say(err); return false; }
    this.setState({ busy: true });
    try {
      const { booking } = await api.createBooking({ date, name: trial.name, pax, start, dur, channel: 'Walk-in', phone: '', note: '', status: 'seated', tables: [tid] });
      this.upsert(booking);
      this.setState({ selB: booking.id, selT: null });
      this.say(`Walk-in ${pax} คน → ${this.tname(date, tid)} · Check in แล้ว`);
      return true;
    } catch (e) { this.fail(e); return false; } finally { this.setState({ busy: false }); }
  }

  async createBooking(f: FormState, dur: number) {
    this.setState({ busy: true });
    try {
      const { booking } = await api.createBooking({ date: f.date, name: f.name.trim(), pax: f.pax, start: f.time, dur, channel: f.channel, phone: f.phone.trim(), note: f.note.trim(), email: f.email.trim(), status: f.status });
      this.upsert(booking);
      this.setState({ screen: 'timeline', date: f.date, selB: booking.id, filter: 'attention', form: blankForm(), time: defaultTime(f.date) });
      this.say(`${booking.no} · เพิ่ม ${booking.name} ใน ${fmtD(f.date)} แล้ว`);
      this.refreshWindow();
    } catch (e) { this.fail(e); } finally { this.setState({ busy: false }); }
  }

  /** Edit booking details (name, date, time, duration, party size…). Waits for the server, which re-checks capacity. */
  async editBooking(id: string, patch: BookingPatch) {
    const b = this.state.bookings.find(x => x.id === id); if (!b) return false;
    if (!patch.date || patch.date === b.date) {
      const ok = this.confirmCheck({ ...b, ...patch, tables: this.eff(b) }); if (!ok) return false;
      Object.assign(patch, ok);
    }
    this.setState({ busy: true }); this.pending++;
    try {
      const { booking } = await api.patchBooking(id, patch);
      this.upsert(booking);
      if (booking.date !== b.date) {
        this.say(`ย้าย ${booking.name} ไป ${fmtD(booking.date)} ${hm(booking.start)} แล้ว — กรุณาจัดโต๊ะใหม่`);
        this.openDate(booking.date); this.setState({ selB: booking.id, filter: 'attention' });
      } else this.say(`บันทึกการแก้ไข ${booking.no} แล้ว`);
      return true;
    } catch (e) { this.fail(e); return false; } finally { this.pending--; this.setState({ busy: false }); }
  }

  // ---------- layouts ----------
  async useLayout(date: string, id: string) {
    const prev = this.state.dayLayout;
    this.setState(x => ({ dayLayout: { ...x.dayLayout, [date]: id } }));
    try {
      await api.setDayLayout(date, id);
      this.say(`ใช้ผัง “${this.state.layouts[id].name}” สำหรับ ${fmtD(date)}`);
    } catch (e) { this.setState({ dayLayout: prev }); this.fail(e); }
  }
  startEdit() {
    const s = this.state, id = this.layoutId(s.date), l = s.layouts[id];
    this.setState({ edit: true, draft: structuredClone(l.tables), draftName: l.name, draftCap: structuredClone(l.capacity || DEFAULT_CAPACITY), selT: null, selB: null });
  }
  stopEdit() { this.setState({ edit: false, draft: null, draftName: '', draftCap: null, selT: null }); }

  async saveLayout(id: string) {
    const { draft, draftCap, draftName } = this.state; if (!draft || !draftCap) return;
    const name = draftName.trim(); if (!name) { this.say('กรุณาตั้งชื่อผัง'); return; }
    this.setState({ busy: true });
    try {
      await api.saveLayout(id, { name, tables: draft, capacity: draftCap });
      this.setState(x => ({ layouts: { ...x.layouts, [id]: { name, tables: draft, capacity: draftCap } } }));
      this.stopEdit();
      this.say(`บันทึก “${name}” แล้ว`);
    } catch (e) { this.fail(e); } finally { this.setState({ busy: false }); }
  }
  async saveLayoutAs(name: string) {
    const { draft, draftCap, date } = this.state; if (!draft || !draftCap) return;
    this.setState({ busy: true });
    try {
      const { id } = await api.createLayout({ name, tables: draft, capacity: draftCap, date });
      this.setState(x => ({ layouts: { ...x.layouts, [id]: { name, tables: draft, capacity: draftCap } }, dayLayout: { ...x.dayLayout, [date]: id }, newLayoutName: '' }));
      this.stopEdit();
      this.say(`บันทึก “${name}” และใช้กับ ${fmtD(date)} แล้ว`);
    } catch (e) { this.fail(e); } finally { this.setState({ busy: false }); }
  }
  async deleteLayout(id: string) {
    const l = this.state.layouts[id]; if (!l || id === 'daily') return;
    this.setState({ busy: true });
    try {
      await api.deleteLayout(id);
      this.setState(x => {
        const layouts = { ...x.layouts }; delete layouts[id];
        return { layouts, dayLayout: Object.fromEntries(Object.entries(x.dayLayout).filter(([, v]) => v !== id)) };
      });
      this.stopEdit();
      this.say(`ลบผัง “${l.name}” แล้ว — วันที่เคยใช้ผังนี้กลับไปใช้ผังปกติ`);
    } catch (e) { this.fail(e); } finally { this.setState({ busy: false }); }
  }

  // ---------- navigation ----------
  openDate(d: string) {
    this.stopEdit();
    this.setState({ date: d, selB: null, time: defaultTime(d) });
    this.refreshWindow();
  }
  /** Jump to today at the current time (floor plan slider + timeline scroll). */
  goNow() {
    tickClock();
    if (this.state.date !== clock.today) this.openDate(clock.today);
    this.setState({ time: nowSlot() });
    this.scrollTimelineToNow();
  }
  /** Timeline scroll container; set by Timeline. */
  timelineEl: HTMLDivElement | null = null;
  scrollTimelineToNow() {
    // After React has rendered the (possibly new) day.
    setTimeout(() => {
      const el = this.timelineEl; if (!el) return;
      const x = LABW + (Math.min(CLOSE, Math.max(OPEN, clock.now)) - OPEN) * PX;
      el.scrollTo({ left: Math.max(0, x - (el.clientWidth - LABW) / 3), behavior: document.hidden ? 'auto' : 'smooth' });
    }, 0);
  }

  go(screen: AppState['screen'], extra: Partial<AppState> = {}) {
    this.stopEdit();
    this.setState({ screen, ...extra });
    this.refreshWindow();
  }

  // ---------- pointer / drag ----------
  rowAt(cy: number) {
    const el = this.rowsEl; if (!el) return null;
    const y = cy - el.getBoundingClientRect().top;
    const r = this.rowTops.find(r => y >= r.top && y < r.top + r.h);
    return r ? r.id : null;
  }

  /** Pointer drag on a timeline bar: move (time + row) or resize (duration). Click selects. */
  barDown(b: Booking, rowId: string, mode: 'move' | 'resize', e: RPointerEvent) {
    e.stopPropagation(); e.preventDefault();
    const sx = e.clientX, sy = e.clientY; let moved = false, dm = 0;
    const mv = (ev: PointerEvent) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 4) return;
      moved = true; dm = Math.round(dx / PX / 15) * 15;
      this.setState({ drag: { id: b.id, rowId, mode, dm, dy: mode === 'move' ? dy : 0 } });
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); this.setState({ drag: null });
      if (!moved) { this.setState({ selB: b.id }); return; }
      if (mode === 'resize') { const dur = clampDur(b.start, b.dur + dm); if (this.change(b.id, { dur })) this.say(`${b.name} · ${fmtDur(dur)} (ถึง ${hm(b.start + dur)})`); return; }
      const target = this.rowAt(ev.clientY) || rowId; const start = Math.max(OPEN, Math.min(CLOSE - 30, b.start + dm));
      const tables = [...new Set(b.tables.map(t => (t === rowId ? target : t)))];
      if (this.change(b.id, { start, tables })) this.say(`${b.name} → ${this.tnames(b.date, tables, ' + ')} · ${hm(start)}–${hm(start + b.dur)}`);
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  }

  /** Drag a table around the floor plan while editing a layout. */
  startMove(t: Table, e: RPointerEvent) {
    if (!this.state.edit || !this.floorEl) return;
    e.preventDefault(); e.stopPropagation();
    const r = this.floorEl.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, tx = t.x, ty = t.y;
    this.setState({ selT: t.id });
    const mv = (ev: PointerEvent) => {
      const x = Math.max(3, Math.min(97, tx + (ev.clientX - sx) / r.width * 100)), y = Math.max(3, Math.min(97, ty + (ev.clientY - sy) / r.height * 100));
      this.updDraft(t.id, { x: Math.round(x * 2) / 2, y: Math.round(y * 2) / 2 });
    };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  }
  updDraft(id: string, patch: Partial<Table>) { this.setState(s => ({ draft: s.draft ? s.draft.map(t => (t.id === id ? { ...t, ...patch } : t)) : s.draft })); }

  /** Native HTML5 drag from the booking list onto a table row / floor table. */
  startDnd(id: string, e: RDragEvent) {
    this.dnd = { id }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', id);
    setTimeout(() => this.setState({ dragging: id }), 0);
  }
  endDnd = () => { this.dnd = null; this.setState({ dragging: null, dragOver: null }); };
  dropTargetHandlers(tid: string, enabled = true) {
    return {
      onDragOver: (e: RDragEvent) => { if (!enabled || !this.dnd) return; e.preventDefault(); if (this.state.dragOver !== tid) this.setState({ dragOver: tid }); },
      onDragLeave: () => { if (this.state.dragOver === tid) this.setState({ dragOver: null }); },
      onDrop: (e: RDragEvent) => { e.preventDefault(); const id = this.dnd?.id; this.endDnd(); if (id) this.assign(id, tid); },
    };
  }
}

export const store = new Store();
export const useApp = () => useSyncExternalStore(store.subscribe, store.getState);
