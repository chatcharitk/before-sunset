// Public booking flow (served at /book). Talks only to the public API; never sees other guests' data.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { GuestState, Zone } from '../types';
import { api, type GuestTable, type GuestTables, type Slot } from '../api';
import { C, MONO, chip } from '../lib/constants';
import { GUEST_DAYS, GUEST_LEAD_MIN, GUEST_MAX_PAX, GUEST_SLOTS, KITCHEN_CLOSE, ONLINE_LAST, ONLINE_OPEN, STAY, ZONE_NAME } from '../../shared/rules';
import { DIET_OPTIONS, HALAL_EN, HALAL_TH, SPICE_OPTIONS, TERMS, VENUE } from '../../shared/venue';
import { RS, chairSpots, planRooms, planView, tableSize, viewRatio } from '../lib/floor';
import { addD, clock, fmtD, fmtDLong, hm } from '../lib/time';
import MonthCalendar from '../components/MonthCalendar';

const OCCASIONS = ['ไม่มี', 'วันเกิด', 'ครบรอบ', 'ธุรกิจ', 'ดินเนอร์คู่รัก'];
const CCS = ['+66', '+44', '+1', '+86', '+81', '+33', '+49', '+61'];
const CONTACTS = ['LINE', 'WhatsApp', 'Email', 'Facebook'];
const STEPS: GuestState['step'][] = [1, 2, 3, 4];
const STEP_NAMES = { 1: 'จำนวนและเวลา', 2: 'เลือกโต๊ะ', 3: 'ข้อมูลผู้จอง', 4: 'สำรองโต๊ะแล้ว' } as const;

const input: CSSProperties = { minHeight: 48, border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 12, padding: '0 14px', fontSize: 15, color: C.ink, width: '100%' };
const lbl: CSSProperties = { display: 'grid', gap: 6, fontSize: 13, fontWeight: 500 };
const h = { fontSize: 14, fontWeight: 600 } as const;
const round = { width: 44, height: 44, borderRadius: 22, border: `1px solid ${C.line2}`, background: '#FFFFFF', fontSize: 18, cursor: 'pointer' } as const;
const outlineBtn = { minHeight: 48, border: `1px solid ${C.line2}`, borderRadius: 12, background: '#FFFFFF', fontSize: 14, cursor: 'pointer', color: C.ink, display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' } as const;
/** Extra tap area around each table on the guest plan, in px. */
const HIT_X = 10, HIT_Y = 3;
const baht = (n: number) => '฿' + n.toLocaleString('en-US');

/** Today is bookable only while some slot is still ahead of the online lead time. */
const todayOpen = () => GUEST_SLOTS.some(t => t > clock.now + GUEST_LEAD_MIN);
const firstDay = () => (todayOpen() ? clock.today : addD(clock.today, 1));

export const blankG = (): GuestState => ({ step: 1, pax: 2, date: firstDay(), time: null, tables: [], occasion: 'ไม่มี', first: '', last: '', cc: '+66', phone: '', email: '', contact: 'LINE', diets: [], spice: '', note: '', agree: false, submitting: false, error: null, no: '', minSpend: null });

function Chips({ items, active, onPick }: { items: string[]; active: (v: string) => boolean; onPick: (v: string) => void }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {items.map(z => {
        const c = chip(active(z));
        return <button key={z} type="button" onClick={() => onPick(z)} style={{ minHeight: 44, padding: '0 14px', borderRadius: 22, fontSize: 13, cursor: 'pointer', border: `1px solid ${c.borderColor}`, background: c.background, color: c.color, whiteSpace: 'nowrap' }}>{z}</button>;
      })}
    </div>
  );
}

const Section = ({ children }: { children: ReactNode }) => <div style={{ display: 'grid', gap: 8 }}>{children}</div>;

/** .ics file for "add to calendar" (times converted from Bangkok to UTC). */
function downloadIcs(no: string, date: string, time: number, pax: number) {
  const [y, m, d] = date.split('-').map(Number);
  const fmt = (min: number) => new Date(Date.UTC(y, m - 1, d, 0, min - 7 * 60)).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Eat Sight Story//Booking//TH', 'BEGIN:VEVENT', `UID:${no}@eatsightstory`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`, `DTSTART:${fmt(time)}`, `DTEND:${fmt(time + STAY)}`,
    `SUMMARY:Eat Sight Story · ${pax} ท่าน`, `DESCRIPTION:เลขที่จอง ${no}`, `LOCATION:${VENUE.address.replace(/,/g, '\\,')}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  a.download = `${no}.ics`; a.click(); URL.revokeObjectURL(a.href);
}

/** Why a table can't be picked right now, or null when it can. */
function blockReason(t: GuestTable, info: GuestTables, picked: GuestTable[], pax: number): string | null {
  if (!t.free) return 'ไม่ว่าง';
  if (info.price[t.zone] == null || pax > info.max[t.zone]) return `${ZONE_NAME[t.zone]} สูงสุด ${info.max[t.zone]} ท่าน`;
  const first = picked[0];
  if (first && !picked.includes(t) && (first.floor !== t.floor || first.zone !== t.zone)) return 'ต่างโซน';
  return null;
}

/** Guest floor plan: free tables can be tapped; several tables in one zone can be combined. */
function GuestFloor({ info, floor, sel, pax, onToggle }: { info: GuestTables; floor: number; sel: string[]; pax: number; onToggle: (t: GuestTable) => void }) {
  const picked = info.tables.filter(t => sel.includes(t.id));
  const rooms = planRooms(floor);
  // Zoomed to this floor's tables so they are as large as possible to tap.
  const floorTables = info.tables.filter(t => t.floor === floor);
  const view = planView(floorTables);
  const zoom = 100 / view.w;
  const k = 0.62 * zoom; // the full plan is roughly 400px wide on a phone
  const door = rooms.find(r => r.k === 'door');
  const doorHidden = !!door && door.t + door.h / 2 > view.y + view.h;
  return (
    <div style={{ position: 'relative', flex: 'none', width: '100%', aspectRatio: String(viewRatio(view)), background: '#F1F0EC', border: '1px solid #D6D3CC', borderRadius: 10, overflow: 'hidden', userSelect: 'none' }}>
      <div style={{ position: 'absolute', left: `${-view.x * zoom}%`, top: `${-view.y / view.h * 100}%`, width: `${zoom * 100}%`, height: `${100 / view.h * 100}%` }}>
      {rooms.map((r, i) => {
        const [bg, border, radius, color, fs, fw] = RS[r.k];
        return <div key={i} style={{ position: 'absolute', left: r.l + '%', top: r.t + '%', width: r.w + '%', height: r.h + '%', background: bg, border, borderRadius: radius, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', fontSize: Math.max(9, parseFloat(fs) * 0.9), fontWeight: fw, color, writingMode: r.v ? 'vertical-rl' : 'horizontal-tb', overflow: 'hidden', lineHeight: 1.2 }}>{r.label || ''}</div>;
      })}
      {floorTables.map(t => {
        const on = sel.includes(t.id), why = on ? null : blockReason(t, info, picked, pax);
        const sz = tableSize(t);
        const bg = on ? C.accent : why ? '#E3E1DC' : '#FFFFFF';
        const border = on ? `2px solid ${C.accent}` : why ? '1.5px solid #CFCBC3' : `1.5px solid ${t.zone === 'river' ? C.teal : C.ink}`;
        return (
          <button key={t.id} type="button" onClick={() => !why && onToggle(t)} disabled={!!why} aria-pressed={on} aria-label={`โต๊ะ ${t.label} ${t.seats} ที่นั่ง ${why || ''}`}
            style={{ position: 'absolute', left: t.x + '%', top: t.y + '%', width: `calc(${sz.w}% + ${HIT_X * 2}px)`, height: `calc(${sz.h}% + ${HIT_Y * 2}px)`, transform: `translate(-50%,-50%) rotate(${t.rot}deg)`, padding: 0, border: 0, background: 'transparent', cursor: why ? 'not-allowed' : 'pointer' }}>
            {/* The button is larger than the drawn table (HIT_X / HIT_Y) so it is easier to tap on a phone. */}
            <span style={{ position: 'absolute', inset: `${HIT_Y}px ${HIT_X}px` }}>
            {chairSpots(t, k).map((c, i) => (
              <span key={i} style={{ position: 'absolute', left: c.l, top: c.t, width: c.w, height: c.h, transform: 'translate(-50%,-50%)', borderRadius: 3, background: on ? C.accent : '#FFFFFF', opacity: on ? 0.5 : why ? 0.5 : 1, border: `1px solid ${on ? C.accent : '#8A877F'}` }} />
            ))}
            <span style={{ position: 'absolute', inset: 0, background: bg, border, borderRadius: t.shape === 'round' ? '50%' : 6, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ transform: `rotate(${-t.rot}deg)`, display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.1, color: on ? '#FFFFFF' : why ? '#9A968E' : C.ink }}>
                <span style={{ fontFamily: MONO, fontSize: 11, fontWeight: 600 }}>{t.label}</span>
                <span style={{ fontSize: 10 }}>{on ? '✓' : `${t.seats} ที่`}</span>
              </span>
            </span>
            </span>
          </button>
        );
      })}
      </div>
      {doorHidden && <span style={{ position: 'absolute', bottom: 0, left: `${(door!.l + door!.w / 2 - view.x) / view.w * 100}%`, transform: 'translateX(-50%)', background: '#FFFFFF', border: '1.5px dashed #8A877F', borderBottom: 0, borderRadius: '8px 8px 0 0', padding: '2px 12px', fontSize: 11, fontWeight: 600, color: C.ink, whiteSpace: 'nowrap' }}>ทางเข้า ↓</span>}
    </div>
  );
}

export default function GuestFlow() {
  const [g, setGState] = useState<GuestState>(blankG);
  const setG = <K extends keyof GuestState>(k: K, v: GuestState[K]) => setGState(x => ({ ...x, [k]: v }));
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [info, setInfo] = useState<GuestTables | null>(null);
  const [floor, setFloor] = useState(1);
  const [heroOk, setHeroOk] = useState(true);
  const [honeypot, setHoneypot] = useState('');

  useEffect(() => {
    let cancelled = false;
    setSlots(null);
    api.availability(g.date, g.pax).then(r => { if (!cancelled) setSlots(r.slots); }).catch(() => { if (!cancelled) setSlots([]); });
    return () => { cancelled = true; };
  }, [g.date, g.pax]);

  const loadTables = () => {
    if (g.time == null) return;
    setInfo(null);
    api.guestTables(g.date, g.time, g.pax).then(setInfo).catch(e => setGState(x => ({ ...x, error: (e as Error).message })));
  };
  useEffect(() => { if (g.step === 2) loadTables(); }, [g.step, g.date, g.time, g.pax]); // eslint-disable-line react-hooks/exhaustive-deps

  const avail = slots ? slots.filter(s => s.ok).length : 0;
  const when = `${fmtD(g.date)} · ${g.time != null ? hm(g.time) : '—'}`;
  const fullName = (g.first + ' ' + g.last).trim();
  const picked = info ? info.tables.filter(t => g.tables.includes(t.id)) : [];
  const seats = picked.reduce((a, t) => a + t.seats, 0);
  const zone: Zone | null = picked[0]?.zone ?? null;
  const price = zone && info ? info.price[zone] : null;

  const toggle = (t: GuestTable) => setG('tables', g.tables.includes(t.id) ? g.tables.filter(x => x !== t.id) : [...g.tables, t.id].slice(-4));

  const submit = async () => {
    setGState(x => ({ ...x, submitting: true, error: null }));
    try {
      const r = await api.guestBook({ date: g.date, time: g.time, pax: g.pax, tables: g.tables, first: g.first, last: g.last, cc: g.cc, phone: g.phone, email: g.email,
        contact: g.contact, occasion: g.occasion, diets: g.diets, spice: g.spice, note: g.note, agree: g.agree, website: honeypot });
      setGState(x => ({ ...x, step: 4, no: r.no, minSpend: r.minSpend, submitting: false }));
    } catch (e) {
      const err = e as { status?: number; message: string };
      // Table taken meanwhile: send the guest back to pick again.
      if (err.status === 409) setGState(x => ({ ...x, step: 2, tables: [], submitting: false, error: err.message }));
      else setGState(x => ({ ...x, submitting: false, error: err.message }));
    }
  };

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g.email.trim());
  const v3 = !!g.first.trim() && g.phone.replace(/\D/g, '').length >= 6 && emailOk && g.agree;
  let btn = { label: 'ถัดไป · เลือกโต๊ะ', on: g.time != null, act: () => { setFloor(1); setGState(x => ({ ...x, step: 2, tables: [], error: null })); } };
  if (g.step === 2) btn = { label: seats >= g.pax ? 'ถัดไป · ข้อมูลผู้จอง' : `เลือกโต๊ะให้พอ ${g.pax} ที่ (เลือกแล้ว ${seats})`, on: seats >= g.pax, act: () => setGState(x => ({ ...x, step: 3, error: null })) };
  if (g.step === 3) btn = { label: g.submitting ? 'กำลังส่ง…' : 'สำรองโต๊ะ', on: v3 && !g.submitting, act: () => { void submit(); } };
  if (g.step === 4) btn = { label: 'จองโต๊ะอีกครั้ง', on: true, act: () => setGState(blankG()) };

  const tablesText = picked.map(t => `ชั้น ${t.floor} · ${t.label}`).join(' + ');
  const confirmRows: [string, string][] = [['เลขที่จอง', g.no], ['สถานะ', 'สำรองโต๊ะ · รอชำระ'], ['วันที่', fmtD(g.date)], ['เวลา', (g.time != null ? `${hm(g.time)}–${hm(g.time + STAY)}` : '') + ' · ถือโต๊ะ 15 นาที'], ['จำนวน', `${g.pax} ท่าน`], ['โต๊ะ', `${tablesText}${zone ? ' · ' + ZONE_NAME[zone] : ''}`], ['ชื่อ', fullName]];
  const back = g.step === 2 || g.step === 3;

  return (
    <>
      <div style={{ flex: 'none', display: 'grid', gap: 10, padding: '12px 20px', borderBottom: `1px solid ${C.grid}` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 32 }}>
          {back && (
            <button onClick={() => setGState(x => ({ ...x, step: (x.step - 1) as GuestState['step'], error: null }))} aria-label="ย้อนกลับ" style={{ width: 32, height: 32, borderRadius: 16, border: `1px solid ${C.line2}`, background: '#FFFFFF', cursor: 'pointer', fontSize: 15 }}>‹</button>
          )}
          <div style={{ display: 'grid', lineHeight: 1.25 }}>
            <span style={{ fontSize: 11, color: C.muted }}>ร้านอาหารริมน้ำ วิววัดอรุณ</span>
            <span style={{ fontSize: 15, fontWeight: 600 }}>Eat Sight Story</span>
          </div>
        </div>
        <div style={{ display: 'grid', gap: 6 }}>
          <div style={{ display: 'flex', gap: 4 }}>{STEPS.map(i => <span key={i} style={{ flex: 1, height: 3, borderRadius: 2, background: i <= g.step ? C.accent : C.line }} />)}</div>
          <span style={{ fontSize: 12, color: C.muted }}>ขั้นตอน {STEPS.indexOf(g.step) + 1} จาก {STEPS.length} · {STEP_NAMES[g.step]}</span>
        </div>
      </div>

      <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: '16px 20px 20px', display: 'flex', flexDirection: 'column', gap: 20 }}>
        {g.error && <div role="alert" style={{ background: '#F6DEDB', color: C.danger, borderRadius: 12, padding: '12px 14px', fontSize: 13, lineHeight: 1.5 }}>{g.error}</div>}

        {g.step === 1 && (
          <>
            {heroOk
              ? <img src="/hero.jpg" alt="วิววัดอรุณยามเย็น" onError={() => setHeroOk(false)} style={{ height: 150, flex: 'none', width: '100%', objectFit: 'cover', borderRadius: 16 }} />
              : <div style={{ height: 150, flex: 'none', borderRadius: 16, background: 'repeating-linear-gradient(135deg,#ECEAE5 0 10px,#F4F3F0 10px 20px)' }} />}
            <div style={{ display: 'grid', gap: 4 }}>
              <h1 style={{ margin: 0, fontWeight: 600, fontSize: 24, lineHeight: 1.2 }}>จองโต๊ะ</h1>
              <span style={{ fontSize: 13, color: C.muted, lineHeight: 1.6 }}>อาหารไทยริมแม่น้ำเจ้าพระยา วิววัดอรุณ<br />รับจองออนไลน์ {hm(ONLINE_OPEN)}–{hm(ONLINE_LAST)} · ครัวปิด {hm(KITCHEN_CLOSE)} · ใช้โต๊ะได้ {STAY / 60} ชั่วโมง</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={h}>จำนวนลูกค้า</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <button onClick={() => setGState(x => ({ ...x, pax: Math.max(1, x.pax - 1), time: null }))} aria-label="ลดจำนวน" style={round}>−</button>
                <span style={{ fontWeight: 600, fontSize: 22, minWidth: 24, textAlign: 'center' }}>{g.pax}</span>
                <button onClick={() => setGState(x => ({ ...x, pax: Math.min(GUEST_MAX_PAX, x.pax + 1), time: null }))} aria-label="เพิ่มจำนวน" style={round}>+</button>
              </div>
            </div>
            {g.pax >= 6 && <span style={{ fontSize: 12, color: C.muted, marginTop: -12, lineHeight: 1.6 }}>จองออนไลน์ได้สูงสุด 6 ท่าน (Riverside) / {GUEST_MAX_PAX} ท่าน (Non-Riverside) · กลุ่มใหญ่กว่านี้ กรุณาติดต่อร้านทาง <a href={VENUE.line} target="_blank" rel="noopener noreferrer" style={{ color: C.ink }}>LINE</a> หรือ <a href={VENUE.whatsapp} target="_blank" rel="noopener noreferrer" style={{ color: C.ink }}>WhatsApp</a></span>}
            <Section>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={h}>วันที่</span>
                <span style={{ fontSize: 13, fontWeight: 600 }}>{fmtDLong(g.date)}</span>
              </div>
              <MonthCalendar large value={g.date} min={firstDay()} max={addD(clock.today, GUEST_DAYS - 1)}
                onChange={d => setGState(x => ({ ...x, date: d, time: null }))} />
              <span style={{ fontSize: 12, color: C.muted }}>รับจองล่วงหน้าได้ถึง {fmtDLong(addD(clock.today, GUEST_DAYS - 1))} · หากต้องการจองล่วงหน้ามากกว่านี้ กรุณาติดต่อร้าน</span>
            </Section>
            <Section>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={h}>เวลา · {fmtD(g.date)}</span>
                <span style={{ fontSize: 12, color: C.muted }}>{!slots ? 'กำลังโหลด…' : avail ? `ว่าง ${avail} ช่วงเวลา` : g.date === clock.today ? 'ปิดรับจองวันนี้แล้ว' : 'เต็มแล้ว'}</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6 }}>
                {(slots || []).map(({ time: t, ok }) => {
                  const c = chip(g.time === t);
                  return (
                    <button key={t} onClick={() => ok && setG('time', t)} disabled={!ok}
                      style={{ minHeight: 44, border: `1px solid ${c.borderColor}`, borderRadius: 10, fontFamily: MONO, fontSize: 13, cursor: ok ? 'pointer' : 'not-allowed', background: c.background, color: c.color, opacity: ok ? 1 : 0.35, textDecoration: ok ? 'none' : 'line-through' }}>{hm(t)}</button>
                  );
                })}
              </div>
            </Section>
            <Section>
              <span style={h}>โอกาสพิเศษ</span>
              <Chips items={OCCASIONS} active={z => g.occasion === z} onPick={z => setG('occasion', z)} />
            </Section>
          </>
        )}

        {g.step === 2 && (
          <>
            <div style={{ display: 'grid', gap: 4 }}>
              <span style={{ fontWeight: 600, fontSize: 24, lineHeight: 1.2 }}>เลือกโต๊ะ</span>
              <span style={{ fontSize: 13, color: C.muted }}>{g.pax} ท่าน · {when}{info?.holiday ? ' · ราคาวันหยุด/เทศกาล' : ''}</span>
            </div>
            {!info ? <span style={{ fontSize: 13, color: C.muted }}>กำลังโหลดผังโต๊ะ…</span> : (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {(['river', 'inside'] as const).map(z => (
                    <div key={z} style={{ borderStyle: 'solid', borderWidth: '1px 1px 1px 4px', borderColor: `${zone === z ? C.ink : C.line} ${zone === z ? C.ink : C.line} ${zone === z ? C.ink : C.line} ${z === 'river' ? C.teal : C.ink}`, borderRadius: 10, padding: '8px 10px', display: 'grid', gap: 2 }}>
                      <span style={{ fontSize: 12, fontWeight: 600 }}>{ZONE_NAME[z]}</span>
                      <span style={{ fontSize: 11, color: C.muted }}>{info.price[z] != null && g.pax <= info.max[z] ? `ขั้นต่ำ ${baht(info.price[z]!)}` : `สูงสุด ${info.max[z]} ท่าน`}</span>
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 2, background: C.seg, padding: 3, borderRadius: 10 }}>
                  {[1, 2].map(f => {
                    const free = info.tables.filter(t => t.floor === f && t.free).length;
                    return <button key={f} onClick={() => setFloor(f)} style={{ flex: 1, border: 0, borderRadius: 8, minHeight: 40, fontSize: 13, fontWeight: 500, cursor: 'pointer', background: floor === f ? '#FFFFFF' : 'transparent', color: C.ink }}>ชั้น {f} <span style={{ fontSize: 11, color: C.muted }}>· ว่าง {free} โต๊ะ</span></button>;
                  })}
                </div>
                <GuestFloor info={info} floor={floor} sel={g.tables} pax={g.pax} onToggle={toggle} />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, fontSize: 11, color: C.muted }}>
                  <span><i style={{ display: 'inline-block', width: 10, height: 10, border: `1.5px solid ${C.teal}`, borderRadius: 2, marginRight: 4, verticalAlign: -1 }} />Riverside ว่าง</span>
                  <span><i style={{ display: 'inline-block', width: 10, height: 10, border: `1.5px solid ${C.ink}`, borderRadius: 2, marginRight: 4, verticalAlign: -1 }} />Non-Riverside ว่าง</span>
                  <span><i style={{ display: 'inline-block', width: 10, height: 10, background: '#E3E1DC', borderRadius: 2, marginRight: 4, verticalAlign: -1 }} />ไม่ว่าง</span>
                  <span><i style={{ display: 'inline-block', width: 10, height: 10, background: C.accent, borderRadius: 2, marginRight: 4, verticalAlign: -1 }} />ที่เลือก</span>
                </div>
                <span style={{ fontSize: 12, color: C.muted, lineHeight: 1.6 }}>เลือกได้หลายโต๊ะในโซนและชั้นเดียวกัน เพื่อให้ที่นั่งพอสำหรับ {g.pax} ท่าน</span>
                {picked.length > 0 && (
                  <div style={{ display: 'grid', gap: 4, background: C.bg, borderRadius: 12, padding: 14 }}>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{tablesText} · {ZONE_NAME[zone!]}</span>
                    <span style={{ fontSize: 12, color: seats >= g.pax ? C.teal : C.danger }}>{seats} ที่นั่ง สำหรับ {g.pax} ท่าน{seats < g.pax ? ' — เลือกโต๊ะเพิ่ม' : ''}</span>
                    {price != null && <span style={{ fontSize: 13 }}>ยอดใช้จ่ายขั้นต่ำ (Minimum Spending) <b style={{ fontFamily: MONO }}>{baht(price)}</b></span>}
                  </div>
                )}
              </>
            )}
          </>
        )}

        {g.step === 3 && (
          <>
            <div style={{ display: 'grid', gap: 4 }}>
              <span style={{ fontWeight: 600, fontSize: 24, lineHeight: 1.2 }}>ข้อมูลผู้จอง</span>
              <span style={{ fontSize: 13, color: C.muted }}>{g.pax} ท่าน · {when} · {tablesText}{price != null ? ` · ขั้นต่ำ ${baht(price)}` : ''}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label style={lbl}>ชื่อ<input value={g.first} onChange={e => setG('first', e.target.value)} autoComplete="given-name" maxLength={60} style={input} /></label>
              <label style={lbl}>นามสกุล<input value={g.last} onChange={e => setG('last', e.target.value)} autoComplete="family-name" maxLength={60} style={input} /></label>
            </div>
            <div style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 500 }}>เบอร์มือถือ</span>
              <div style={{ display: 'flex', gap: 6, overflowX: 'auto', overflowY: 'hidden', paddingBottom: 18 }}>
                {CCS.map(c => {
                  const k = chip(g.cc === c);
                  return <button key={c} onClick={() => setG('cc', c)} style={{ flex: 'none', minHeight: 36, padding: '0 10px', borderRadius: 18, fontFamily: MONO, fontSize: 12, cursor: 'pointer', border: `1px solid ${k.borderColor}`, background: k.background, color: k.color }}>{c}</button>;
                })}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <span style={{ flex: 'none', minHeight: 48, display: 'flex', alignItems: 'center', padding: '0 12px', border: `1px solid ${C.line2}`, borderRadius: 12, fontFamily: MONO, fontSize: 15, background: C.bg }}>{g.cc}</span>
                <input value={g.phone} onChange={e => setG('phone', e.target.value.replace(/[^\d\s-]/g, '').slice(0, 20))} inputMode="tel" autoComplete="tel-national" placeholder="81 234 5678" style={{ ...input, fontFamily: MONO }} />
              </div>
            </div>
            <label style={lbl}>อีเมล · ใช้ส่งยืนยันการจอง
              <input value={g.email} onChange={e => setG('email', e.target.value)} type="email" autoComplete="email" maxLength={120} style={{ ...input, borderColor: g.email && !emailOk ? C.danger : C.line2 }} />
            </label>
            {/* Honeypot for bots: hidden from people, must stay empty. */}
            <input value={honeypot} onChange={e => setHoneypot(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" style={{ position: 'absolute', left: -9999, width: 1, height: 1, opacity: 0 }} />
            <Section>
              <span style={h}>ช่องทางติดต่อที่สะดวก</span>
              <Chips items={CONTACTS} active={z => g.contact === z} onPick={z => setG('contact', z)} />
            </Section>
            <Section>
              <span style={h}>อาหารที่แพ้ / ข้อจำกัด</span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {DIET_OPTIONS.map(z => {
                  const a = g.diets.includes(z);
                  return (
                    <button key={z} onClick={() => setG('diets', a ? g.diets.filter(x => x !== z) : [...g.diets, z])} aria-pressed={a}
                      style={{ minHeight: 44, padding: '0 14px', borderRadius: 22, fontSize: 13, cursor: 'pointer', border: `1px solid ${a ? C.teal : C.line2}`, background: a ? '#D3E6E2' : '#FFFFFF', color: a ? '#1E5E57' : C.ink, whiteSpace: 'nowrap' }}>{(a ? '✓ ' : '') + z}</button>
                  );
                })}
              </div>
              <span style={{ fontSize: 12, color: C.muted, lineHeight: 1.6 }}>{HALAL_TH}<br />{HALAL_EN}</span>
            </Section>
            <Section>
              <span style={h}>ระดับความเผ็ด</span>
              <Chips items={SPICE_OPTIONS} active={z => g.spice === z} onPick={z => setG('spice', g.spice === z ? '' : z)} />
            </Section>
            <label style={lbl}>คำขอพิเศษ
              <textarea value={g.note} onChange={e => setG('note', e.target.value)} rows={3} maxLength={500} placeholder="รายละเอียดอาหารที่แพ้ เค้กวันเกิด เก้าอี้เด็ก…" style={{ border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 12, padding: '12px 14px', fontSize: 15, resize: 'none', color: C.ink }} />
            </label>
            <button onClick={() => setG('agree', !g.agree)} aria-pressed={g.agree}
              style={{ display: 'flex', gap: 12, alignItems: 'flex-start', textAlign: 'left', border: `1px solid ${C.line2}`, borderRadius: 12, background: C.bg, padding: 14, cursor: 'pointer', color: C.ink }}>
              <span style={{ flex: 'none', width: 22, height: 22, borderRadius: 6, border: `1.5px solid ${C.ink}`, background: g.agree ? C.ink : '#FFFFFF', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13 }}>{g.agree ? '✓' : ''}</span>
              <span style={{ fontSize: 13, lineHeight: 1.6 }}>
                ยอมรับเงื่อนไขการจอง
                <ul style={{ margin: '4px 0', paddingLeft: 18 }}>{TERMS.map(t => <li key={t}>{t}</li>)}</ul>
                และยินยอมให้ร้านใช้ชื่อ เบอร์ และอีเมลเพื่อจัดการการจองนี้
              </span>
            </button>
          </>
        )}

        {g.step === 4 && (
          <>
            <div style={{ display: 'grid', gap: 10, justifyItems: 'center', textAlign: 'center', paddingTop: 8 }}>
              <span style={{ width: 60, height: 60, borderRadius: 30, background: '#7A5BA6', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26 }}>✓</span>
              <span style={{ fontWeight: 600, fontSize: 26, lineHeight: 1.2 }}>สำรองโต๊ะแล้ว</span>
              <span style={{ fontSize: 13, color: C.muted, lineHeight: 1.6 }}>การจองจะได้รับการยืนยันเมื่อร้านได้รับยอดใช้จ่ายขั้นต่ำ<br />ส่งรายละเอียดไปที่ {g.email} แล้ว</span>
            </div>
            <div style={{ border: `1px solid ${C.line}`, borderRadius: 14, padding: '4px 16px' }}>
              {confirmRows.map(([k, v]) => (
                <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '11px 0', borderBottom: `1px solid ${C.grid}`, fontSize: 13 }}>
                  <span style={{ color: C.muted, whiteSpace: 'nowrap' }}>{k}</span><span style={{ fontWeight: 500, textAlign: 'right' }}>{v}</span>
                </div>
              ))}
            </div>
            {g.minSpend != null && (
              <div style={{ display: 'grid', gap: 8, background: '#EBE3F4', borderRadius: 14, padding: 16 }}>
                <span style={{ fontSize: 13, fontWeight: 600 }}>ชำระยอดใช้จ่ายขั้นต่ำ <span style={{ fontFamily: MONO }}>{baht(g.minSpend)}</span></span>
                <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 12px', fontSize: 13 }}>
                  <span style={{ color: C.muted }}>ธนาคาร</span><span>{VENUE.bank.bank} · {VENUE.bank.type}</span>
                  <span style={{ color: C.muted }}>ชื่อบัญชี</span><span>{VENUE.bank.account}</span>
                  <span style={{ color: C.muted }}>เลขที่บัญชี</span><span style={{ fontFamily: MONO, fontWeight: 600 }}>{VENUE.bank.no}</span>
                </div>
                <span style={{ fontSize: 12, lineHeight: 1.6 }}>โอนแล้วกรุณาส่งสลิปพร้อมเลขที่จอง <b>{g.no}</b> ให้ร้านทาง LINE หรือ WhatsApp</span>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <a href={VENUE.line} target="_blank" rel="noopener noreferrer" style={outlineBtn}>ส่งสลิปทาง LINE</a>
                  <a href={VENUE.whatsapp} target="_blank" rel="noopener noreferrer" style={outlineBtn}>WhatsApp</a>
                </div>
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button onClick={() => g.time != null && downloadIcs(g.no, g.date, g.time, g.pax)} style={outlineBtn}>เพิ่มในปฏิทิน</button>
              <a href={VENUE.maps} target="_blank" rel="noopener noreferrer" style={outlineBtn}>แผนที่ร้าน</a>
            </div>
            <div style={{ fontSize: 12, color: C.muted, lineHeight: 1.7, background: C.bg, borderRadius: 12, padding: 14 }}>
              {VENUE.address}<br />
              <b style={{ color: C.ink }}>ทางร้านไม่มีที่จอดรถ</b> · No parking at the restaurant<br />
              โทร <a href={VENUE.tel} style={{ color: C.ink }}>{VENUE.phone}</a> · <a href={VENUE.whatsapp} target="_blank" rel="noopener noreferrer" style={{ color: C.ink }}>WhatsApp</a> · <a href={VENUE.line} target="_blank" rel="noopener noreferrer" style={{ color: C.ink }}>LINE</a> · <a href={VENUE.facebook} target="_blank" rel="noopener noreferrer" style={{ color: C.ink }}>Facebook</a>
            </div>
          </>
        )}
      </div>

      <div style={{ flex: 'none', borderTop: `1px solid ${C.line}`, padding: '12px 20px calc(16px + env(safe-area-inset-bottom))', display: 'grid', gap: 8, background: '#FFFFFF' }}>
        {g.step !== 4 && (
          <div style={{ fontSize: 12, color: C.muted }}>{`${g.pax} ท่าน · ${fmtD(g.date)}${g.time != null ? ' · ' + hm(g.time) : ''}${price != null && g.step > 1 ? ' · ขั้นต่ำ ' + baht(price) : ''}`}</div>
        )}
        <button onClick={() => btn.on && btn.act()} disabled={!btn.on}
          style={{ border: 0, borderRadius: 14, minHeight: 52, fontSize: 15, fontWeight: 600, cursor: btn.on ? 'pointer' : 'not-allowed', background: btn.on ? (g.step === 4 ? C.ink : C.accent) : C.disabled, color: '#FFFFFF' }}>{btn.label}</button>
      </div>
    </>
  );
}
