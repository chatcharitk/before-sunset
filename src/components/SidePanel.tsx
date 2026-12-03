import { useState, type CSSProperties } from 'react';
import type { AppState, Booking, Capacity, Channel, Table } from '../types';
import { store, useApp } from '../store';
import { C, CH, MONO } from '../lib/constants';
import { FLOORS, RD, mk } from '../lib/floor';
import { CLOSE, DEFAULT_CAPACITY, OPEN, STAY, ZONES, ZONE_NAME, findClash, holidayOn, live, menuTotal, tableZone } from '../../shared/rules';
import { SlipButton, payByText } from './Slip';
import { STATUS } from '../lib/status';
import { clock, fmtB, fmtD, fmtDur, hm } from '../lib/time';

export default function SidePanel() {
  const s = useApp();
  const selB = s.bookings.find(b => b.id === s.selB && b.date === s.date);
  if (s.edit) return <LayoutEditor s={s} />;
  if (selB) return <BookingDetail key={selB.id} b={selB} />;
  const selT = s.selT ? store.tablesFor(s.date).find(t => t.id === s.selT) : undefined;
  if (selT) return <TableDetail key={selT.id} s={s} t={selT} />;
  return <DaySummary s={s} />;
}

/** All of a table's bookings for the day, plus a quick walk-in. */
function TableDetail({ s, t }: { s: AppState; t: Table }) {
  const [pax, setPax] = useState(Math.min(2, t.seats));
  const [name, setName] = useState('');
  const list = s.bookings.filter(b => b.date === s.date && b.tables.includes(t.id)).sort((a, b) => a.start - b.start);
  const isToday = s.date === clock.today;
  const now = Math.floor(clock.now / 15) * 15;
  const busyNow = isToday ? findClash(list, t.id, now, now + 1, undefined, 0) : undefined;
  // A walk-in may only stay until the table's next booking.
  const start = Math.max(OPEN, now);
  const next = list.find(b => live(b) && b.start >= start);
  const room = Math.min(STAY, next ? next.start - start : STAY);
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div style={{ display: 'grid', gap: 4 }}>
          <span style={{ fontSize: 12, color: C.muted }}>{FLOORS.length > 1 ? `ชั้น ${t.floor} · ` : ''}{ZONE_NAME[tableZone(t)]} · {t.seats} ที่นั่ง</span>
          <span style={{ fontFamily: MONO, fontWeight: 600, fontSize: 24 }}>โต๊ะ {t.label}</span>
        </div>
        <button onClick={() => store.setState({ selT: null })} aria-label="ปิด" style={{ flex: 'none', border: 0, background: C.seg, borderRadius: 6, width: 28, height: 28, cursor: 'pointer', fontSize: 13 }}>✕</button>
      </div>
      <div style={{ display: 'grid', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 500, color: C.muted }}>การจองของโต๊ะนี้ · {fmtD(s.date)} ({list.length})</span>
        {list.length === 0 && <span style={{ fontSize: 13, color: C.faint }}>ยังไม่มีการจอง</span>}
        {list.map(b => {
          const d = store.disp(b);
          return (
            <button key={b.id} onClick={() => store.setState({ selB: b.id })}
              style={{ display: 'grid', gap: 4, textAlign: 'left', borderStyle: 'solid', borderWidth: '1px 1px 1px 4px', borderColor: `${C.line} ${C.line} ${C.line} ${STATUS[d.k].fill}`, borderRadius: 10, background: '#FFFFFF', padding: '8px 10px', cursor: 'pointer', color: C.ink, opacity: live(b) ? 1 : 0.6 }}>
              <span style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                <span style={{ fontFamily: MONO, fontSize: 12.5, fontWeight: 500 }}>{hm(b.start)}–{hm(b.start + b.dur)}</span>
                <span style={{ fontSize: 12 }}>{b.pax} คน</span>
              </span>
              <span style={{ fontSize: 13, fontWeight: 500 }}>{b.name}</span>
              <span style={{ alignSelf: 'start', fontSize: 11, fontWeight: 600, padding: '2px 6px', borderRadius: 4, background: d.bg, color: d.c }}>{d.label}</span>
            </button>
          );
        })}
      </div>
      {isToday && (
        <div style={{ display: 'grid', gap: 10, background: C.bg, borderRadius: 12, padding: 14 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>รับ Walk-in ที่โต๊ะนี้</span>
          {busyNow ? <span style={{ fontSize: 12, color: C.danger }}>โต๊ะนี้มีลูกค้าอยู่ตอนนี้ ({busyNow.name})</span>
            : room < 30 ? <span style={{ fontSize: 12, color: C.danger }}>มีจองต่อเวลา {hm(next!.start)} ({next!.name}) — เหลือไม่ถึง 30 นาที</span> : (
            <>
              <input value={name} onChange={e => setName(e.target.value)} placeholder="ชื่อลูกค้า (ไม่บังคับ)" maxLength={80} style={field} />
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
                <button onClick={() => setPax(p => Math.max(1, p - 1))} style={step}>−</button>
                <span style={{ fontWeight: 600, minWidth: 20, textAlign: 'center' }}>{pax}</span>
                <button onClick={() => setPax(p => Math.min(40, p + 1))} style={step}>+</button>
                <span>คน</span>
              </div>
              {room < STAY && <span style={{ fontSize: 12, color: '#8A6212' }}>มีจองต่อเวลา {hm(next!.start)} — นั่งได้ {fmtDur(room)}</span>}
              {pax > t.seats && <span style={{ fontSize: 12, color: '#8A6212' }}>เกินที่นั่งของโต๊ะ ({t.seats}) — รวมโต๊ะเพิ่มได้หลัง Check in</span>}
              <button onClick={() => { if (!s.busy) void store.walkIn(t.id, pax, name.trim(), room); }} disabled={s.busy}
                style={{ borderRadius: 8, padding: 10, fontSize: 13, fontWeight: 600, cursor: 'pointer', ...ACTION_STYLE.primary }}>Walk-in · Check in เลย ({hm(start)}–{hm(start + room)})</button>
            </>
          )}
        </div>
      )}
    </>
  );
}

function DaySummary({ s }: { s: AppState }) {
  const dayB = s.bookings.filter(b => b.date === s.date);
  const dayLive = dayB.filter(live);
  const { pk, pkAt } = store.dayPeak(s.date);
  const cap = store.capFor(s.date);
  const pkColor = pk >= cap.total * 0.9 ? C.danger : C.accent;
  const isToday = s.date === clock.today;

  const stats: { k: string; v: string; color: string }[] = [{ k: 'รอจัดโต๊ะ', v: String(dayB.filter(b => live(b) && b.status === 'confirmed' && store.seats(b) < b.pax).length), color: STATUS.needs.chipInk }];
  if (isToday) {
    stats.push({ k: 'Check in อยู่ตอนนี้', v: `${dayB.filter(b => b.status === 'seated').reduce((a, b) => a + b.pax, 0)} คน`, color: STATUS.seated.chipInk });
    stats.push({ k: 'เกินเวลา / มาสาย', v: String(dayB.filter(b => { const k = store.disp(b).k; return k === 'over' || k === 'late'; }).length), color: STATUS.late.chipInk });
  }
  stats.push({ k: 'ไม่มาตามนัด', v: String(dayB.filter(b => b.status === 'noshow').length), color: C.ink });
  stats.push({ k: 'ยกเลิก', v: String(dayB.filter(b => b.status === 'cancelled').length), color: C.ink });
  stats.push({ k: 'สำรองโต๊ะ · รอชำระ', v: String(dayB.filter(b => b.status === 'pending').length), color: STATUS.pending.chipInk });
  stats.push({ k: 'ยอดใช้จ่ายขั้นต่ำที่รับแล้ว', v: fmtB(dayLive.reduce((a, b) => a + (b.deposit ? b.deposit.amt : 0), 0)), color: C.ink });
  stats.push({ k: 'ผังโต๊ะ', v: s.layouts[store.layoutId(s.date)]?.name || '—', color: C.ink });

  const hol = s.settings ? holidayOn(s.settings, s.date) : undefined;
  const chCount: Partial<Record<Channel, number>> = {};
  dayLive.forEach(b => { chCount[b.channel] = (chCount[b.channel] || 0) + 1; });

  return (
    <>
      {hol && (
        <div style={{ display: 'grid', gap: 4, background: '#FBEBC8', borderRadius: 12, padding: '12px 14px', color: '#5E3C08' }}>
          <span style={{ fontSize: 11, fontWeight: 500, opacity: 0.8 }}>★ วันหยุด / เทศกาล · ใช้ราคาวันหยุด</span>
          <span style={{ fontSize: 15, fontWeight: 600 }}>{hol.name || fmtD(hol.date)}</span>
          {hol.detail && <span style={{ fontSize: 12, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{hol.detail}</span>}
        </div>
      )}
      <div style={{ display: 'grid', gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 500, color: C.muted }}>ลูกค้าในร้านสูงสุด</span>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
          <span style={{ fontWeight: 600, fontSize: 40, lineHeight: 1 }}>{pk}</span>
          <span style={{ fontSize: 13, color: C.muted }}>/ {cap.total} เวลา {hm(pkAt)}</span>
        </div>
        <div style={{ height: 6, background: C.seg, borderRadius: 3, overflow: 'hidden' }}><div style={{ height: '100%', width: Math.min(100, pk / cap.total * 100) + '%', background: pkColor }} /></div>
        <span style={{ fontSize: 12, color: C.muted, lineHeight: 1.6 }}>ตรวจเพดาน {cap.total} คนทุก 15 นาที{Object.values(cap.floors).some(v => v > 0) ? ` · ${Object.entries(cap.floors).filter(([, v]) => v > 0).map(([f, v]) => `ชั้น ${f} สูงสุด ${v}`).join(' · ')}` : ''} โต๊ะจึงหมุนเวียนได้หลายรอบต่อวัน</span>
      </div>
      <div style={{ display: 'grid', borderTop: `1px solid ${C.line}` }}>
        {stats.map(st => (
          <div key={st.k} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '10px 0', borderBottom: `1px solid ${C.line}`, fontSize: 13 }}>
            <span style={{ color: C.muted }}>{st.k}</span><span style={{ fontWeight: 500, whiteSpace: 'nowrap', color: st.color }}>{st.v}</span>
          </div>
        ))}
      </div>
      <div style={{ display: 'grid', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 500, color: C.muted }}>แยกตามช่องทาง</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {(Object.keys(chCount) as Channel[]).map(k => (
            <span key={k} style={{ padding: '4px 8px', borderRadius: 4, fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap', background: CH[k].bg, color: CH[k].c }}>{CH[k].l} · {chCount[k]}</span>
          ))}
        </div>
      </div>
    </>
  );
}

type ActionKind = 'primary' | 'dark' | 'outline' | 'danger';
const ACTION_STYLE: Record<ActionKind, CSSProperties> = {
  primary: { background: STATUS.seated.fill, color: '#fff', border: 0 },
  dark: { background: C.ink, color: '#fff', border: 0 },
  outline: { background: '#FFFFFF', color: C.ink, border: `1px solid ${C.line2}` },
  danger: { background: 'transparent', color: C.danger, border: 0 },
};

const k = { color: C.muted } as const;
const field: CSSProperties = { border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 8, padding: '8px 10px', fontSize: 13, color: C.ink, width: '100%', minWidth: 0 };
const lbl: CSSProperties = { display: 'grid', gap: 4, fontSize: 12, fontWeight: 500, color: C.muted };
const step = { width: 26, height: 26, borderRadius: 6, border: `1px solid ${C.line2}`, background: '#FFFFFF', cursor: 'pointer' } as const;
const TIMES = (() => { const a: number[] = []; for (let t = OPEN; t <= CLOSE - 30; t += 15) a.push(t); return a; })();
const DURS = (() => { const a: number[] = []; for (let m = 30; m <= 360; m += 15) a.push(m); return a; })();

function BookingDetail({ b }: { b: Booking }) {
  const [editing, setEditing] = useState(false);
  const sel = store.dec(b);
  const A = (label: string, fn: () => void, kind: ActionKind) => ({ label, fn, kind });
  let actions: ReturnType<typeof A>[] = [];
  if (b.status === 'pending') {
    actions = [A('ยืนยันการจอง (ไม่ต้องชำระ)', () => store.setStatus(b, 'confirmed'), 'outline')];
    if (b.tables.length) actions.push(A('นำออกจากโต๊ะ', () => store.saveB(b.id, { tables: [] }), 'outline'));
    actions.push(A('ยกเลิกการจอง', () => store.setStatus(b, 'cancelled'), 'danger'));
  } else if (b.status === 'confirmed') {
    actions = [A('Check in', () => store.setStatus(b, 'seated'), 'primary'), A('ไม่มาตามนัด', () => store.setStatus(b, 'noshow'), 'outline')];
    if (b.tables.length) actions.push(A('นำออกจากโต๊ะ', () => store.saveB(b.id, { tables: [] }), 'outline'));
    actions.push(A('ยกเลิกการจอง', () => store.setStatus(b, 'cancelled'), 'danger'));
  } else if (b.status === 'seated') {
    actions = [A('ชำระเงินแล้ว · คืนโต๊ะ', () => store.setStatus(b, 'done'), 'dark'), A('กลับเป็นยืนยัน', () => store.setStatus(b, 'confirmed'), 'outline')];
  } else {
    actions = [A('กู้คืนเป็นยืนยัน', () => store.setStatus(b, 'confirmed'), 'outline')];
  }

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div style={{ display: 'grid', gap: 4, minWidth: 0 }}>
          <span style={{ fontFamily: MONO, fontSize: 12, color: C.muted }}>{b.no}</span>
          <span style={{ fontWeight: 600, fontSize: 22, lineHeight: 1.2 }}>{b.name}</span>
        </div>
        <button onClick={() => store.setState({ selB: null })} aria-label="ปิด" style={{ flex: 'none', border: 0, background: C.seg, borderRadius: 6, width: 28, height: 28, cursor: 'pointer', fontSize: 13 }}>✕</button>
      </div>
      <span style={{ alignSelf: 'flex-start', fontSize: 12, fontWeight: 600, padding: '3px 8px', borderRadius: 4, background: sel.stBg, color: sel.stColor }}>{sel.statusText}</span>
      {editing ? <BookingEditForm b={b} onDone={() => setEditing(false)} /> : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0,1fr)', gap: '10px 14px', fontSize: 13, alignItems: 'center' }}>
            <span style={k}>เวลา</span><span>{sel.whenText}</span>
            <span style={k}>ระยะเวลา</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button onClick={() => b.dur > 30 && store.change(b.id, { dur: b.dur - 15 })} style={step}>−</button>
              <span style={{ minWidth: 56, textAlign: 'center' }}>{sel.durText}</span>
              <button onClick={() => b.start + b.dur + 15 <= CLOSE && store.change(b.id, { dur: b.dur + 15 })} disabled={b.start + b.dur + 15 > CLOSE} style={step}>+</button>
            </div>
            <span style={k}>จำนวน</span><span>{b.pax} คน</span>
            <span style={k}>ติดต่อ</span><span style={{ fontFamily: MONO, overflowWrap: 'anywhere' }}>{b.phone}</span>
            {b.email && <><span style={k}>อีเมล</span><span style={{ overflowWrap: 'anywhere' }}>{b.email}</span></>}
            {b.contactVia && <><span style={k}>ยืนยันทาง</span><span>{b.contactVia}</span></>}
            <span style={k}>ช่องทาง</span><span><span style={{ padding: '2px 7px', borderRadius: 4, fontSize: 12, fontWeight: 500, background: sel.chBg, color: sel.chColor }}>{sel.chLabel}</span></span>
            <span style={k}>โต๊ะ</span><span style={{ fontFamily: MONO }}>{sel.tablesText}</span>
            {(b.diets.length > 0 || b.spice) && <><span style={k}>อาหาร</span><span style={{ color: b.diets.length ? C.danger : C.ink }}>{[...b.diets, b.spice].filter(Boolean).join(' · ')}</span></>}
          </div>
          {b.note && <div style={{ fontSize: 13, lineHeight: 1.6, background: C.bg, borderRadius: 8, padding: 12 }}>{b.note}</div>}
          <Payment b={b} />
          {live(b) && b.status !== 'done' && <MergeTables b={b} />}
          <div style={{ display: 'grid', gap: 8 }}>
            <button onClick={() => setEditing(true)} style={{ borderRadius: 8, padding: 10, fontSize: 13, fontWeight: 500, cursor: 'pointer', ...ACTION_STYLE.outline }}>แก้ไขรายละเอียด</button>
            {actions.map(a => (
              <button key={a.label} onClick={a.fn} style={{ borderRadius: 8, padding: 10, fontSize: 13, fontWeight: 500, cursor: 'pointer', ...ACTION_STYLE[a.kind] }}>{a.label}</button>
            ))}
          </div>
        </>
      )}
    </>
  );
}

/** Minimum Spending: amount due and whether it has been paid. */
function Payment({ b }: { b: Booking }) {
  const suggested = store.suggestedMinSpend(b);
  const due = b.minSpend ?? suggested;
  const [amt, setAmt] = useState(due ?? 0);
  return (
    <div style={{ display: 'grid', gap: 8, background: b.deposit ? '#E8F2EC' : b.status === 'pending' ? STATUS.pending.chipBg : C.bg, borderRadius: 12, padding: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontSize: 12, fontWeight: 600 }}>{b.menu ? 'ชำระเงินงานพิเศษ (เต็มจำนวน)' : 'ยอดใช้จ่ายขั้นต่ำ (Minimum Spending)'}</span>
        <span style={{ fontFamily: MONO, fontSize: 15, fontWeight: 600 }}>{due != null ? fmtB(due) : '—'}</span>
      </div>
      {b.menu && (
        <div style={{ display: 'grid', gap: 2, fontSize: 12 }}>
          {b.menu.map(m => <span key={m.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>★ {m.name} ×{m.qty}</span><span style={{ fontFamily: MONO, color: C.muted }}>{fmtB(m.price * m.qty)}</span></span>)}
          {b.menu.filter(m => m.extra).map(m => <span key={m.id + '+'} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>ค่าที่นั่งเพิ่ม +{fmtB(m.extra!)} ×{m.qty}</span><span style={{ fontFamily: MONO, color: C.muted }}>{fmtB(m.extra! * m.qty)}</span></span>)}
          <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8, color: C.muted }}><span>ยอดรวมที่ต้องชำระ</span><span style={{ fontFamily: MONO }}>{fmtB(menuTotal(b.menu))}</span></span>
        </div>
      )}
      {b.menu && (b.slipAt || payByText(b)) && !b.deposit && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: b.slipAt ? '#1F6B3A' : payByText(b).startsWith('เลย') ? C.danger : '#8A6212' }}>{b.slipAt ? '✓ ลูกค้าส่งสลิปแล้ว — ตรวจยอดก่อนยืนยัน' : payByText(b)}</span>
          <SlipButton b={b} style={{ padding: '5px 8px', fontSize: 11 }} />
        </div>
      )}
      {b.minSpend == null && suggested != null && <span style={{ fontSize: 11, color: C.muted }}>ยอดตามโซนโต๊ะและจำนวนคน</span>}
      {b.deposit ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 12, color: '#1F6B3A', fontWeight: 500 }}>✓ ชำระแล้ว {fmtB(b.deposit.amt)} · {b.deposit.method}{b.deposit.at ? ` · ${fmtD(b.deposit.at)}` : ''}</span>
          <button onClick={() => window.confirm('ยกเลิกบันทึกการชำระเงินนี้?') && store.saveB(b.id, { deposit: null })} style={{ border: 0, background: 'transparent', color: C.muted, fontSize: 11, cursor: 'pointer' }}>แก้ไข</button>
        </div>
      ) : live(b) && b.status !== 'done' ? (
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <NumInput value={amt} empty={0} onChange={setAmt} />
          <button onClick={() => amt > 0 && store.recordPayment(b, amt)} disabled={amt <= 0}
            style={{ flex: 1, borderRadius: 8, padding: '8px 6px', fontSize: 12, fontWeight: 600, cursor: amt > 0 ? 'pointer' : 'not-allowed', ...ACTION_STYLE.primary, background: amt > 0 ? STATUS.seated.fill : C.disabled }}>
            {b.status === 'pending' ? 'รับชำระแล้ว · ยืนยัน' : 'บันทึกรับชำระ'}
          </button>
        </div>
      ) : <span style={{ fontSize: 12, color: C.muted }}>ยังไม่ชำระ</span>}
    </div>
  );
}

/** Add or remove tables for a booking: free tables on the same floor, nearest first. */
function MergeTables({ b }: { b: Booking }) {
  const [open, setOpen] = useState(false);
  const all = store.tablesFor(b.date), cur = store.eff(b);
  const first = all.find(t => t.id === cur[0]);
  const day = store.day(b.date);
  const seats = store.seats(b);
  const options = all
    .filter(t => (!first || t.floor === first.floor) && (cur.includes(t.id) || !findClash(day, t.id, b.start, b.start + b.dur, b.id, 0)))
    .sort((x, y) => first ? Math.hypot(x.x - first.x, (x.y - first.y) * 1.4) - Math.hypot(y.x - first.x, (y.y - first.y) * 1.4) : x.floor - y.floor || x.y - y.y)
    .slice(0, 12);
  const toggle = (id: string) => {
    const tables = cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id];
    if (store.change(b.id, { tables })) store.say(tables.length ? `${b.name} → ${store.tnames(b.date, tables, ' + ')} (${store.seats(b, tables)} ที่)` : `${b.name} · นำออกจากโต๊ะแล้ว`);
  };
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <button onClick={() => setOpen(o => !o)} style={{ display: 'flex', justifyContent: 'space-between', border: 0, background: 'transparent', padding: 0, cursor: 'pointer', fontSize: 13, fontWeight: 500, color: C.ink }}>
        <span>จัดโต๊ะ / รวมโต๊ะ <span style={{ color: seats < b.pax ? C.danger : C.muted, fontWeight: 400 }}>· {seats}/{b.pax} ที่</span></span><span style={{ color: C.muted }}>{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {options.map(t => {
              const on = cur.includes(t.id);
              return (
                <button key={t.id} onClick={() => toggle(t.id)} aria-pressed={on}
                  style={{ border: `1px solid ${on ? C.ink : C.line2}`, background: on ? C.ink : '#FFFFFF', color: on ? '#FFFFFF' : C.ink, borderRadius: 8, padding: '6px 9px', fontSize: 12, fontFamily: MONO, cursor: 'pointer' }}>
                  {FLOORS.length > 1 ? `${t.floor}-` : ''}{t.label} · {t.seats}
                </button>
              );
            })}
          </div>
          <span style={{ fontSize: 11, color: C.faint, lineHeight: 1.5 }}>แสดงโต๊ะว่าง เรียงจากใกล้ที่สุด · กลุ่มเกิน 4 คนให้ Admin จัดโต๊ะ</span>
        </>
      )}
    </div>
  );
}

/** Edit name, contact, date, time, duration, party size, channel and note. */
function BookingEditForm({ b, onDone }: { b: Booking; onDone: () => void }) {
  const { busy } = useApp();
  const [f, setF] = useState({ name: b.name, phone: b.phone === '—' ? '' : b.phone, email: b.email || '', date: b.date, start: b.start, dur: b.dur, pax: b.pax, channel: b.channel, note: b.note, minSpend: b.minSpend ?? 0 });
  const set = <K extends keyof typeof f>(key: K, v: (typeof f)[K]) => setF(x => ({ ...x, [key]: v }));
  const moved = f.date !== b.date;
  // Live check on the same day; a move to another day is checked by the server.
  // Hard problems block saving; a clash only within the table-reset buffer is confirmed on save.
  const warn = !moved && live(b) ? store.check({ ...b, ...f, email: f.email || null, minSpend: f.minSpend || null, tables: store.eff(b) }, 0) : null;
  const times = TIMES.includes(f.start) ? TIMES : [...TIMES, f.start].sort((x, y) => x - y);
  const durs = DURS.includes(f.dur) ? DURS : [...DURS, f.dur].sort((x, y) => x - y);

  const save = async () => {
    if (!f.name.trim()) { store.say('กรุณาใส่ชื่อลูกค้า'); return; }
    const patch: Record<string, unknown> = {};
    if (f.name.trim() !== b.name) patch.name = f.name.trim();
    if ((f.phone.trim() || '—') !== b.phone) patch.phone = f.phone.trim() || '—';
    if (f.note.trim() !== b.note) patch.note = f.note.trim();
    if (f.email.trim() !== (b.email || '')) patch.email = f.email.trim();
    if ((f.minSpend || null) !== b.minSpend) patch.minSpend = f.minSpend || null;
    (['date', 'start', 'dur', 'pax', 'channel'] as const).forEach(key => { if (f[key] !== b[key]) patch[key] = f[key]; });
    if (!Object.keys(patch).length) { onDone(); return; }
    if (await store.editBooking(b.id, patch)) onDone();
  };

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <label style={lbl}>ชื่อลูกค้า<input value={f.name} onChange={e => set('name', e.target.value)} maxLength={80} style={field} /></label>
      <label style={lbl}>เบอร์โทร / LINE ID<input value={f.phone} onChange={e => set('phone', e.target.value)} maxLength={60} style={{ ...field, fontFamily: MONO }} /></label>
      <label style={lbl}>อีเมล (ส่งแจ้งเตือนให้ลูกค้า)<input value={f.email} onChange={e => set('email', e.target.value)} type="email" maxLength={120} style={field} /></label>
      <label style={lbl}>วันที่<input type="date" value={f.date} onChange={e => e.target.value && set('date', e.target.value)} style={field} /></label>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <label style={lbl}>เวลามาถึง
          <select value={f.start} onChange={e => set('start', +e.target.value)} style={{ ...field, fontFamily: MONO }}>
            {times.map(t => <option key={t} value={t}>{hm(t)}</option>)}
          </select>
        </label>
        <label style={lbl}>ระยะเวลา
          <select value={f.dur} onChange={e => set('dur', +e.target.value)} style={field}>
            {durs.map(m => <option key={m} value={m}>{fmtDur(m)}</option>)}
          </select>
        </label>
      </div>
      <div style={lbl}>จำนวนลูกค้า
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button onClick={() => set('pax', Math.max(1, f.pax - 1))} style={step}>−</button>
          <span style={{ fontSize: 15, fontWeight: 600, color: C.ink, minWidth: 28, textAlign: 'center' }}>{f.pax}</span>
          <button onClick={() => set('pax', Math.min(40, f.pax + 1))} style={step}>+</button>
          <span style={{ fontWeight: 400 }}>คน</span>
        </div>
      </div>
      <label style={lbl}>ช่องทาง
        <select value={f.channel} onChange={e => set('channel', e.target.value as Channel)} style={field}>
          {(Object.keys(CH) as Channel[]).map(c => <option key={c} value={c}>{CH[c].l}</option>)}
        </select>
      </label>
      <div style={{ ...lbl, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>ยอดใช้จ่ายขั้นต่ำ (บาท)<NumInput value={f.minSpend} empty={0} placeholder="ไม่มี" onChange={n => set('minSpend', n)} /></div>
      <label style={lbl}>หมายเหตุ<textarea value={f.note} onChange={e => set('note', e.target.value)} rows={2} maxLength={500} style={{ ...field, resize: 'vertical' }} /></label>
      {moved && b.tables.length > 0 && <span style={{ fontSize: 12, color: '#8A6212', lineHeight: 1.5 }}>ย้ายไป {fmtD(f.date)} — โต๊ะเดิมจะถูกนำออก ต้องจัดโต๊ะใหม่</span>}
      {warn && <span role="alert" style={{ fontSize: 12, color: C.danger, lineHeight: 1.5 }}>{warn}</span>}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <button onClick={onDone} style={{ borderRadius: 8, padding: 10, fontSize: 13, fontWeight: 500, cursor: 'pointer', ...ACTION_STYLE.outline }}>ยกเลิก</button>
        <button onClick={() => { if (!busy && !warn) void save(); }} disabled={busy || !!warn}
          style={{ borderRadius: 8, padding: 10, fontSize: 13, fontWeight: 600, cursor: busy || warn ? 'not-allowed' : 'pointer', border: 0, background: busy || warn ? C.disabled : C.ink, color: '#FFFFFF' }}>
          {busy ? 'กำลังบันทึก…' : 'บันทึก'}
        </button>
      </div>
    </div>
  );
}

/** Positive integer input; empty string → `empty`. */
function NumInput({ value, onChange, placeholder, empty }: { value: number; onChange: (n: number) => void; placeholder?: string; empty: number }) {
  return (
    <input inputMode="numeric" value={value === empty ? '' : String(value)} placeholder={placeholder}
      onChange={e => { const d = e.target.value.replace(/\D/g, '').slice(0, 4); onChange(d ? +d : empty); }}
      style={{ ...field, width: 72, textAlign: 'right', fontFamily: MONO }} />
  );
}

/** Labels that clash with another table on the same floor (case-insensitive), or are empty. */
const badLabels = (ts: Table[]) => {
  const seen = new Map<string, number>();
  ts.forEach(t => { const key = `${t.floor}:${t.label.trim().toLowerCase()}`; seen.set(key, (seen.get(key) || 0) + 1); });
  return new Set(ts.filter(t => !t.label.trim() || (seen.get(`${t.floor}:${t.label.trim().toLowerCase()}`) || 0) > 1).map(t => t.id));
};

function LayoutEditor({ s }: { s: AppState }) {
  const editId = store.layoutId(s.date);
  const tables = store.tablesFor(s.date);
  const cap: Capacity = s.draftCap || DEFAULT_CAPACITY;
  const selT = s.draft ? s.draft.find(t => t.id === s.selT) : undefined;
  const uses = Object.values(s.dayLayout).filter(v => v === editId).length;
  const layoutUses = editId === 'daily' ? 'ทุกวันที่ไม่ได้กำหนดผังพิเศษ' : ` ${uses} วัน`;
  const bad = badLabels(s.draft || []);
  const capOk = cap.total > 0;
  const canSave = !s.busy && bad.size === 0 && capOk && s.draftName.trim().length > 0;
  const setCap = (c: Capacity) => store.setState({ draftCap: c });
  const floorSeats = (f: number) => tables.filter(t => t.floor === f).reduce((a, t) => a + t.seats, 0);

  const addTable = (k: '2' | '4' | 'round') => {
    if (!s.draft) return;
    let n = 21;
    while (s.draft.some(t => t.id === `${s.floor}-T${n}` || (t.floor === s.floor && t.label.toLowerCase() === `t${n}`))) n++;
    const nt = mk('T' + n, s.floor, 62, 40, k === '4' ? 4 : 2, k === 'round' ? RD : {});
    store.setState({ draft: [...s.draft, nt], selT: nt.id });
  };
  const saveLayout = () => { if (canSave) void store.saveLayout(editId); };
  const saveAsLayout = () => {
    const name = s.newLayoutName.trim();
    if (!name) { store.say('กรุณาตั้งชื่อผังใหม่'); return; }
    if (canSave) void store.saveLayoutAs(name);
  };
  const deleteLayout = () => {
    const name = s.layouts[editId]?.name;
    const msg = `ลบผัง “${name}”?` + (uses ? `\nมี ${uses} วันที่ใช้ผังนี้อยู่ จะกลับไปใช้ผังปกติ` : '');
    if (window.confirm(msg)) void store.deleteLayout(editId);
  };

  const sq = { width: 30, height: 30, borderRadius: 8, border: `1px solid ${C.line2}`, background: '#FFFFFF', cursor: 'pointer', fontSize: 15 } as const;
  const sub = { border: `1px solid ${C.line2}`, borderRadius: 8, padding: 8, fontSize: 12, cursor: 'pointer', background: '#FFFFFF' } as const;
  const h = { fontSize: 13, fontWeight: 500, color: C.muted } as const;
  const row = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 13 } as const;

  return (
    <>
      <div style={{ display: 'grid', gap: 6 }}>
        <label style={{ ...lbl, fontSize: 13 }}>ชื่อผัง
          <input value={s.draftName} onChange={e => store.setState({ draftName: e.target.value })} maxLength={60} style={{ ...field, fontSize: 15, fontWeight: 600 }} />
        </label>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 6 }}>
          <span style={{ fontWeight: 600, fontSize: 40, lineHeight: 1 }}>{tables.reduce((a, t) => a + t.seats, 0)}</span>
          <span style={{ fontSize: 13, color: C.muted }}>ที่นั่งในผัง</span>
        </div>
        <span style={{ fontSize: 12, color: C.muted, lineHeight: 1.6 }}>ใช้กับ{layoutUses} · ที่นั่งในผังเกินเพดานได้ แต่ระบบรับลูกค้าพร้อมกันไม่เกินที่ตั้งไว้ด้านล่าง</span>
      </div>

      <div style={{ display: 'grid', gap: 10, background: C.bg, borderRadius: 12, padding: 14 }}>
        <span style={h}>รับลูกค้าพร้อมกันสูงสุด</span>
        <div style={row}>
          <span>ทั้งร้าน</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><NumInput value={cap.total} empty={0} onChange={n => setCap({ ...cap, total: n })} />คน</span>
        </div>
        {FLOORS.length > 1 && FLOORS.map(f => (
          <div key={f} style={row}>
            <span>ชั้น {f} <span style={{ fontSize: 11, color: C.faint }}>({floorSeats(f)} ที่นั่ง)</span></span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <NumInput value={cap.floors[f] || 0} empty={0} placeholder="ไม่จำกัด" onChange={n => setCap({ ...cap, floors: { ...cap.floors, [f]: n } })} />คน
            </span>
          </div>
        ))}
        {!capOk && <span style={{ fontSize: 12, color: C.danger }}>กรุณาใส่จำนวนลูกค้าสูงสุดของทั้งร้าน</span>}
        {FLOORS.length > 1 && <span style={{ fontSize: 11, color: C.faint, lineHeight: 1.5 }}>เว้นว่างชั้นที่ไม่ต้องการจำกัด · ตรวจเพดานชั้นเมื่อจัดโต๊ะ (นับตามชั้นของโต๊ะแรก)</span>}
      </div>

      <div style={{ display: 'grid', gap: 8 }}>
        <span style={h}>{FLOORS.length > 1 ? 'เพิ่มโต๊ะในชั้นนี้' : 'เพิ่มโต๊ะ'}</span>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
          {([['2', '+ 2 ที่'], ['4', '+ 4 ที่'], ['round', '+ โต๊ะกลม']] as const).map(([key, l]) => (
            <button key={key} onClick={() => addTable(key)} style={{ border: `1px solid ${C.ink}`, borderRadius: 8, padding: '8px 2px', fontSize: 12, cursor: 'pointer', background: 'transparent', color: C.ink }}>{l}</button>
          ))}
        </div>
      </div>
      {selT && (
        <div style={{ display: 'grid', gap: 12, background: C.bg, borderRadius: 12, padding: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span style={{ fontWeight: 600, fontSize: 18 }}>{selT.label || '—'}</span><span style={{ fontSize: 12, color: C.muted }}>ลากเพื่อย้าย</span>
          </div>
          <label style={lbl}>ชื่อโต๊ะ
            <input value={selT.label} onChange={e => store.updDraft(selT.id, { label: e.target.value.slice(0, 12) })} maxLength={12} style={{ ...field, fontFamily: MONO, borderColor: bad.has(selT.id) ? C.danger : C.line2 }} />
          </label>
          {bad.has(selT.id) && <span style={{ fontSize: 12, color: C.danger, marginTop: -6 }}>{selT.label.trim() ? `มีโต๊ะชื่อ ${selT.label.trim()} แล้ว` : 'กรุณาตั้งชื่อโต๊ะ'}</span>}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 13 }}>ที่นั่ง</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button onClick={() => selT.seats > 1 && store.updDraft(selT.id, { seats: selT.seats - 1 })} style={sq}>−</button>
              <span style={{ fontFamily: MONO, fontSize: 15, minWidth: 20, textAlign: 'center' }}>{selT.seats}</span>
              <button onClick={() => selT.seats < 16 && store.updDraft(selT.id, { seats: selT.seats + 1 })} style={sq}>+</button>
            </div>
          </div>
          <div style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 13 }}>โซน (ลูกค้าเลือกจองตามโซน)</span>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, background: C.seg, padding: 3, borderRadius: 8 }}>
              {ZONES.map(z => {
                const a = tableZone(selT) === z;
                return <button key={z} onClick={() => store.updDraft(selT.id, { zone: z })} style={{ border: 0, borderRadius: 6, padding: '7px 4px', fontSize: 12, cursor: 'pointer', background: a ? C.ink : 'transparent', color: a ? '#FFFFFF' : C.ink }}>{ZONE_NAME[z]}</button>;
              })}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <button onClick={() => store.updDraft(selT.id, { shape: selT.shape === 'round' ? 'rect' : 'round', rot: 0 })} style={sub}>{selT.shape === 'round' ? 'เปลี่ยนเป็นโต๊ะเหลี่ยม' : 'เปลี่ยนเป็นโต๊ะกลม'}</button>
            <button onClick={() => store.updDraft(selT.id, { chairs: selT.chairs === 'tb' ? 'lr' : 'tb', shape: 'rect' })} style={sub}>หมุนเก้าอี้</button>
          </div>
          <button onClick={() => store.setState(x => ({ draft: x.draft ? x.draft.filter(t => t.id !== selT.id) : x.draft, selT: null }))}
            style={{ border: 0, borderRadius: 8, padding: 6, fontSize: 12, cursor: 'pointer', background: 'transparent', color: C.danger }}>ลบโต๊ะนี้</button>
        </div>
      )}
      {bad.size > 0 && !selT && <span style={{ fontSize: 12, color: C.danger }}>มีชื่อโต๊ะว่างหรือซ้ำกันในชั้นเดียวกัน กรุณาแก้ไขก่อนบันทึก</span>}
      <div style={{ display: 'grid', gap: 8, borderTop: `1px solid ${C.line}`, paddingTop: 14 }}>
        <button onClick={saveLayout} disabled={!canSave}
          style={{ border: 0, borderRadius: 8, padding: 11, fontSize: 13, fontWeight: 600, cursor: canSave ? 'pointer' : 'not-allowed', background: canSave ? C.ink : C.disabled, color: '#FFFFFF' }}>
          {s.busy ? 'กำลังบันทึก…' : `บันทึก “${s.draftName.trim() || '—'}”`}
        </button>
        <div style={{ display: 'flex', gap: 6 }}>
          <input value={s.newLayoutName} onChange={e => store.setState({ newLayoutName: e.target.value })} placeholder="ชื่อผังใหม่" maxLength={60}
            style={{ flex: 1, minWidth: 0, border: `1px solid ${C.line2}`, borderRadius: 8, padding: '9px 10px', fontSize: 13 }} />
          <button onClick={saveAsLayout} disabled={!canSave} style={{ flex: 'none', border: `1px solid ${C.ink}`, borderRadius: 8, padding: '0 10px', fontSize: 12, fontWeight: 500, cursor: canSave ? 'pointer' : 'not-allowed', background: '#FFFFFF' }}>บันทึกเป็นผังใหม่</button>
        </div>
        <button onClick={() => store.stopEdit()} style={{ border: 0, borderRadius: 8, padding: 6, fontSize: 12, cursor: 'pointer', background: 'transparent', color: C.muted }}>ยกเลิกการแก้ไข</button>
        {editId !== 'daily' && (
          <button onClick={deleteLayout} disabled={s.busy} style={{ border: 0, borderRadius: 8, padding: 6, fontSize: 12, cursor: 'pointer', background: 'transparent', color: C.danger }}>ลบผังนี้</button>
        )}
      </div>
    </>
  );
}
