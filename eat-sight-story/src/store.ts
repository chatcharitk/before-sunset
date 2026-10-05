import { useSyncExternalStore } from 'react';
import type { DragEvent as RDragEvent, PointerEvent as RPointerEvent } from 'react';
import type { AppState, Booking, Disp, Status, Table } from './types';
import { CONFIG } from './config';
import { CAP, CH, CLOSE, LS, OPEN, PX } from './lib/constants';
import { NOW, TODAY, fmtB, fmtD, fmtDur, hm } from './lib/time';
import { blankForm, blankG, buildSeed, live } from './lib/seed';

type Patch = Partial<AppState> | ((s: AppState) => Partial<AppState>);

function initialState(): AppState {
  let data = buildSeed();
  try {
    const d = JSON.parse(localStorage.getItem(LS) || 'null');
    if (d && d.v === 4) data = { bookings: d.bookings, layouts: d.layouts, dayLayout: d.dayLayout };
  } catch { /* ignore corrupt storage */ }
  return {
    ...data, screen: 'timeline', date: TODAY, floor: 1, time: 1140, filter: 'open', edit: false, draft: null, selB: null, selT: null,
    drag: null, dragOver: null, dragging: null, toast: null, newLayoutName: '', histRange: 'past', histStatus: 'all', histQ: '', form: blankForm(), g: blankG(),
  };
}

class Store {
  state: AppState = initialState();
  private listeners = new Set<() => void>();
  private toastTimer: ReturnType<typeof setTimeout> | undefined;

  /** DOM + drag bookkeeping that should not trigger renders. */
  rowsEl: HTMLDivElement | null = null;
  floorEl: HTMLDivElement | null = null;
  rowTops: { id: string; top: number; h: number }[] = [];
  dnd: { id: string } | null = null;

  subscribe = (l: () => void) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };
  getState = () => this.state;

  setState = (patch: Patch) => {
    const prev = this.state;
    const next = { ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) };
    this.state = next;
    if (prev.bookings !== next.bookings || prev.layouts !== next.layouts || prev.dayLayout !== next.dayLayout) {
      try { localStorage.setItem(LS, JSON.stringify({ v: 4, bookings: next.bookings, layouts: next.layouts, dayLayout: next.dayLayout })); } catch { /* quota / private mode */ }
    }
    this.listeners.forEach(l => l());
  };

  say(m: string) {
    this.setState({ toast: m });
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.setState({ toast: null }), 3400);
  }

  resetDemo() {
    this.setState({ ...buildSeed(), selB: null, edit: false, draft: null });
    this.say('รีเซ็ตข้อมูลตัวอย่างแล้ว');
  }

  // ---------- model ----------
  buf() { return CONFIG.buffer; }
  layoutId(date: string) { const id = this.state.dayLayout[date] || 'daily'; return this.state.layouts[id] ? id : 'daily'; }
  tablesFor(date: string): Table[] {
    const s = this.state;
    if (s.edit && s.draft && date === s.date) return s.draft;
    return s.layouts[this.layoutId(date)].tables;
  }
  /** Assigned tables that still exist in the day's layout. */
  eff(b: Booking) { const ids = new Set(this.tablesFor(b.date).map(t => t.id)); return b.tables.filter(i => ids.has(i)); }
  seats(b: Booking, tables?: string[]) { const tb = this.tablesFor(b.date); return (tables || this.eff(b)).reduce((a, id) => a + (tb.find(t => t.id === id)?.seats || 0), 0); }
  /** Guests in house per 15-minute slot from open to close. */
  curve(date: string, excl?: string) {
    const bs = this.state.bookings.filter(b => b.date === date && live(b) && b.id !== excl);
    const out: number[] = [];
    for (let t = OPEN; t < CLOSE; t += 15) out.push(bs.reduce((a, b) => a + (b.start <= t && t < b.start + b.dur ? b.pax : 0), 0));
    return out;
  }
  peak(date: string, s: number, e: number, excl?: string) {
    const c = this.curve(date, excl); let m = 0;
    for (let t = s; t < e; t += 15) { const i = (t - OPEN) / 15; if (i >= 0 && i < c.length) m = Math.max(m, c[i]); }
    return m;
  }
  clash(date: string, tid: string, s: number, e: number, excl?: string) {
    const B = this.buf();
    return this.state.bookings.find(b => b.date === date && b.id !== excl && live(b) && b.tables.includes(tid) && b.start < e + B && s < b.start + b.dur + B);
  }
  dayPeak(date: string) {
    const curve = this.curve(date); let pk = 0, pkAt = OPEN;
    curve.forEach((v, i) => { if (v > pk) { pk = v; pkAt = OPEN + i * 15; } });
    return { curve, pk, pkAt };
  }
  nextNo(date: string) { return `ES-${date.slice(2).replace(/-/g, '')}-${String(this.state.bookings.filter(b => b.date === date).length + 1).padStart(3, '0')}`; }

  disp(b: Booking): Disp {
    if (b.status === 'cancelled') return { k: 'cancelled', label: 'ยกเลิก', c: '#8A877F', bg: '#EFEEEA' };
    if (b.status === 'noshow') return { k: 'noshow', label: 'ไม่มาตามนัด', c: '#A3322A', bg: '#F6DEDB' };
    if (b.status === 'done') return { k: 'done', label: 'เสร็จแล้ว', c: '#6B6862', bg: '#EFEEEA' };
    const today = b.date === TODAY;
    if (b.status === 'seated') return today && NOW > b.start + b.dur ? { k: 'over', label: `เกินเวลา ${NOW - b.start - b.dur} นาที`, c: '#A3322A', bg: '#F6DEDB' } : { k: 'seated', label: 'นั่งแล้ว', c: '#2E5B57', bg: '#D3E6E2' };
    const e = this.eff(b);
    if (!e.length) return today && NOW > b.start + 15 ? { k: 'late', label: 'มาสาย · ยังไม่มีโต๊ะ', c: '#A3322A', bg: '#F6DEDB' } : { k: 'needs', label: 'รอจัดโต๊ะ', c: '#A3322A', bg: '#F6DEDB' };
    const st = this.seats(b);
    if (st < b.pax) return { k: 'partial', label: `${e.join('+')} · ขาดอีก ${b.pax - st} ที่`, c: '#8A6212', bg: '#F4E6C8' };
    if (today && NOW > b.start + 15) return { k: 'late', label: `มาสาย · ${e.join('+')}`, c: '#A3322A', bg: '#F6DEDB' };
    return { k: 'confirmed', label: `ยืนยัน · ${e.join('+')}`, c: '#B8471C', bg: '#F3DCCD' };
  }

  /** Display-ready booking fields shared by list, panel and history. */
  dec(b: Booking) {
    const d = this.disp(b), ef = this.eff(b), ch = CH[b.channel];
    return {
      ...b, timeText: `${hm(b.start)}–${hm(b.start + b.dur)}`, chBg: ch.bg, chColor: ch.c, chLabel: ch.l, statusText: d.label, stColor: d.c, stBg: d.bg, durText: fmtDur(b.dur), dateText: fmtD(b.date),
      tablesText: ef.length ? `${ef.join(' + ')} (${this.seats(b)} ที่)` : '—', tablesShort: b.tables.join('+') || '—', whenText: `${fmtD(b.date)} · ${hm(b.start)}–${hm(b.start + b.dur)}`,
      hasDep: !!b.deposit, depShort: b.deposit ? `มัดจำ ${fmtB(b.deposit.amt)}` : '', depText: b.deposit ? `${fmtB(b.deposit.amt)} · ${b.deposit.method}` : 'ไม่มี', depColor: b.deposit ? '#2E5B57' : '#8A877F',
    };
  }

  // ---------- actions ----------
  updB(id: string, patch: Partial<Booking>) { this.setState(s => ({ bookings: s.bookings.map(b => (b.id === id ? { ...b, ...patch } : b)) })); }

  assign(bid: string, tid: string) {
    const b = this.state.bookings.find(x => x.id === bid); if (!b) return;
    if (!live(b)) { this.say('กรุณากู้คืนการจองก่อน'); return; }
    const e = this.eff(b); if (e.includes(tid)) return;
    const c = this.clash(b.date, tid, b.start, b.start + b.dur, b.id);
    if (c) { this.say(`โต๊ะ ${tid} ถูกจองโดย ${c.name} ${hm(c.start)}–${hm(c.start + c.dur)}`); return; }
    const full = e.length && this.seats(b) >= b.pax; const tables = full ? [tid] : [...e, tid];
    this.updB(b.id, { tables }); const st = this.seats(b, tables);
    this.say(st >= b.pax ? `${b.name} → ${tables.join(' + ')} · ${hm(b.start)}–${hm(b.start + b.dur)}` : `${b.name} → ${tables.join(' + ')} · ขาดอีก ${b.pax - st} ที่ — ลากไปวางอีกโต๊ะเพื่อรวมโต๊ะ`);
    this.setState({ selB: b.id });
  }

  /** Apply a patch only if it keeps tables clash-free and the house under CAP. */
  change(id: string, patch: Partial<Booking>) {
    const b = this.state.bookings.find(x => x.id === id); if (!b) return false;
    const nb = { ...b, ...patch };
    if (live(nb)) {
      for (const t of this.eff(nb)) {
        const c = this.clash(nb.date, t, nb.start, nb.start + nb.dur, nb.id);
        if (c) { this.say(`ชนกับ ${c.name} ที่โต๊ะ ${t} (${hm(c.start)}–${hm(c.start + c.dur)} + เตรียมโต๊ะ ${this.buf()} นาที)`); return false; }
      }
      const pk = this.peak(nb.date, nb.start, nb.start + nb.dur, nb.id) + nb.pax;
      if (pk > CAP) { this.say(`ลูกค้าในร้านจะเป็น ${pk} คน — เกินเพดาน 80 คน`); return false; }
    }
    this.updB(id, patch); return true;
  }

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
      if (mode === 'resize') { const dur = Math.max(30, b.dur + dm); if (this.change(b.id, { dur })) this.say(`${b.name} · ${fmtDur(dur)} (ถึง ${hm(b.start + dur)})`); return; }
      const target = this.rowAt(ev.clientY) || rowId; const start = Math.max(OPEN, Math.min(CLOSE - 30, b.start + dm));
      const tables = [...new Set(b.tables.map(t => (t === rowId ? target : t)))];
      if (this.change(b.id, { start, tables })) this.say(`${b.name} → ${tables.join(' + ')} · ${hm(start)}–${hm(start + b.dur)}`);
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

  setStatus(b: Booking, st: Status) {
    const p: Partial<Booking> = { status: st };
    if (st === 'seated' && b.date === TODAY && NOW < b.start) p.start = Math.floor(NOW / 15) * 15;
    if (st === 'done' && b.date === TODAY && NOW > b.start) p.dur = Math.max(30, Math.ceil((NOW - b.start) / 15) * 15);
    if (st === 'noshow' || st === 'cancelled') p.tables = [];
    this.updB(b.id, p);
    this.say({
      seated: `${b.name} นั่งแล้ว`,
      done: `${b.name} ชำระเงินแล้ว — โต๊ะว่างตั้งแต่ ${hm(p.dur ? b.start + p.dur : b.start + b.dur)}`,
      noshow: `${b.name} ไม่มาตามนัด — คืน ${b.pax} ที่นั่ง`,
      cancelled: `ยกเลิก ${b.no} แล้ว`,
      confirmed: `กู้คืน ${b.no} แล้ว`,
    }[st]);
  }

  openDate(d: string) { this.setState({ date: d, selB: null, selT: null, edit: false, draft: null, time: d === TODAY ? Math.ceil(NOW / 15) * 15 : 1140 }); }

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
