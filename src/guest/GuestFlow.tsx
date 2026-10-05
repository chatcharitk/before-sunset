// Public booking flow (served at /book). Talks only to the public API; never sees other guests' data.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { GuestState } from '../types';
import { api, type Slot } from '../api';
import { C, MONO, chip } from '../lib/constants';
import { GUEST_DAYS, GUEST_LEAD_MIN, GUEST_MAX_PAX, SLOTS } from '../../shared/rules';
import { DOW, addD, clock, d2o, fmtD, hm } from '../lib/time';

const ZONES = ['ไม่ระบุ', 'ชั้น 1 · กลางแจ้งริมน้ำ', 'ชั้น 1 · ในร่ม', 'ชั้น 2 · ระเบียง', 'ชั้น 2 · ในร่ม'];
const OCCASIONS = ['ไม่มี', 'วันเกิด', 'ครบรอบ', 'ธุรกิจ', 'ดินเนอร์คู่รัก'];
const CCS = ['+66', '+44', '+1', '+86', '+81', '+33', '+49', '+61'];
const CONTACTS = ['LINE', 'WhatsApp', 'อีเมล', 'SMS'];
const DIETS = ['มังสวิรัติ', 'วีแกน', 'แพ้อาหารทะเล', 'แพ้ถั่ว', 'ไม่ทานกลูเตน', 'ฮาลาล', 'ไม่ทานหมู'];
const STEPS: GuestState['step'][] = [1, 2, 4];
const STEP_NAMES = { 1: 'จำนวนและเวลา', 2: 'ข้อมูลผู้จอง', 3: '', 4: 'ยืนยันแล้ว' } as const;
const ADDRESS = 'Eat Sight Story · ซอยท่าเตียน ถนนมหาราช เขตพระนคร กรุงเทพฯ 10200';
const MAPS_URL = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Eat Sight Story ท่าเตียน กรุงเทพ');

const input: CSSProperties = { minHeight: 48, border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 12, padding: '0 14px', fontSize: 15, color: C.ink, width: '100%' };
const lbl: CSSProperties = { display: 'grid', gap: 6, fontSize: 13, fontWeight: 500 };
const h = { fontSize: 14, fontWeight: 600 } as const;
const round = { width: 44, height: 44, borderRadius: 22, border: `1px solid ${C.line2}`, background: '#FFFFFF', fontSize: 18, cursor: 'pointer' } as const;
const outlineBtn = { minHeight: 48, border: `1px solid ${C.line2}`, borderRadius: 12, background: '#FFFFFF', fontSize: 14, cursor: 'pointer', color: C.ink, display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' } as const;

/** Today is bookable only while some slot is still ahead of the online lead time. */
const todayOpen = () => SLOTS.some(t => t > clock.now + GUEST_LEAD_MIN);
const firstDay = () => (todayOpen() ? clock.today : addD(clock.today, 1));

export const blankG = (): GuestState => ({ step: 1, pax: 2, date: firstDay(), time: null, zone: 'ไม่ระบุ', occasion: 'ไม่มี', first: '', last: '', cc: '+66', phone: '', email: '', contact: 'LINE', diets: [], note: '', agree: false, submitting: false, error: null, no: '' });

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
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`, `DTSTART:${fmt(time)}`, `DTEND:${fmt(time + 120)}`,
    `SUMMARY:Eat Sight Story · ${pax} ท่าน`, `DESCRIPTION:เลขที่จอง ${no}`, `LOCATION:${ADDRESS.replace(/,/g, '\\,')}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  a.download = `${no}.ics`; a.click(); URL.revokeObjectURL(a.href);
}

export default function GuestFlow() {
  const [g, setGState] = useState<GuestState>(blankG);
  const setG = <K extends keyof GuestState>(k: K, v: GuestState[K]) => setGState(x => ({ ...x, [k]: v }));
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [heroOk, setHeroOk] = useState(true);
  const [honeypot, setHoneypot] = useState('');

  useEffect(() => {
    let cancelled = false;
    setSlots(null);
    api.availability(g.date, g.pax).then(r => { if (!cancelled) setSlots(r.slots); }).catch(() => { if (!cancelled) setSlots([]); });
    return () => { cancelled = true; };
  }, [g.date, g.pax]);

  const days = Array.from({ length: GUEST_DAYS }, (_, i) => addD(clock.today, i)).filter(d => d !== clock.today || todayOpen());
  const avail = slots ? slots.filter(s => s.ok).length : 0;
  const when = `${fmtD(g.date)} · ${g.time != null ? hm(g.time) : '—'}`;
  const fullName = (g.first + ' ' + g.last).trim();

  const submit = async () => {
    setGState(x => ({ ...x, submitting: true, error: null }));
    try {
      const r = await api.guestBook({ date: g.date, time: g.time, pax: g.pax, first: g.first, last: g.last, cc: g.cc, phone: g.phone, email: g.email,
        contact: g.contact, zone: g.zone, occasion: g.occasion, diets: g.diets, note: g.note, agree: g.agree, website: honeypot });
      setGState(x => ({ ...x, step: 4, no: r.no, submitting: false }));
    } catch (e) {
      const err = e as { status?: number; message: string };
      // Slot filled up meanwhile: send the guest back to pick another time.
      if (err.status === 409) { setGState(x => ({ ...x, step: 1, time: null, submitting: false, error: err.message })); setSlots(null); api.availability(g.date, g.pax).then(r => setSlots(r.slots)).catch(() => {}); }
      else setGState(x => ({ ...x, submitting: false, error: err.message }));
    }
  };

  const v2 = !!g.first.trim() && g.phone.replace(/\D/g, '').length >= 6 && g.agree;
  let btn = { label: 'ถัดไป', on: g.time != null, act: () => setGState(x => ({ ...x, step: 2, error: null })) };
  if (g.step === 2) btn = { label: g.submitting ? 'กำลังส่ง…' : 'ยืนยันการจอง', on: v2 && !g.submitting, act: () => { void submit(); } };
  if (g.step === 4) btn = { label: 'จองโต๊ะอีกครั้ง', on: true, act: () => setGState(blankG()) };

  const confirmRows: [string, string][] = [['เลขที่จอง', g.no], ['วันที่', fmtD(g.date)], ['เวลา', (g.time != null ? hm(g.time) : '') + ' · ถือโต๊ะ 15 นาที'], ['จำนวน', `${g.pax} ท่าน`], ['โซน', g.zone], ['ชื่อ', fullName], ['ยืนยันทาง', g.contact]];

  return (
    <>
      <div style={{ flex: 'none', display: 'grid', gap: 10, padding: '12px 20px', borderBottom: `1px solid ${C.grid}` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 32 }}>
          {g.step === 2 && (
            <button onClick={() => setG('step', 1)} aria-label="ย้อนกลับ" style={{ width: 32, height: 32, borderRadius: 16, border: `1px solid ${C.line2}`, background: '#FFFFFF', cursor: 'pointer', fontSize: 15 }}>‹</button>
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
              <span style={{ fontSize: 13, color: C.muted, lineHeight: 1.6 }}>อาหารไทยริมแม่น้ำเจ้าพระยา วิววัดอรุณ · เปิดทุกวัน 11:00–22:00</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={h}>จำนวนลูกค้า</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <button onClick={() => setGState(x => ({ ...x, pax: Math.max(1, x.pax - 1), time: null }))} aria-label="ลดจำนวน" style={round}>−</button>
                <span style={{ fontWeight: 600, fontSize: 22, minWidth: 24, textAlign: 'center' }}>{g.pax}</span>
                <button onClick={() => setGState(x => ({ ...x, pax: Math.min(GUEST_MAX_PAX, x.pax + 1), time: null }))} aria-label="เพิ่มจำนวน" style={round}>+</button>
              </div>
            </div>
            {g.pax >= GUEST_MAX_PAX && <span style={{ fontSize: 12, color: C.muted, marginTop: -12 }}>กลุ่มมากกว่า {GUEST_MAX_PAX} ท่าน กรุณาติดต่อร้านทาง LINE หรือโทรศัพท์</span>}
            <Section>
              <span style={h}>วันที่</span>
              <div style={{ display: 'flex', gap: 6, overflowX: 'auto', overflowY: 'hidden', minHeight: 66, paddingBottom: 8 }}>
                {days.map(d => {
                  const a = g.date === d, od = d2o(d);
                  return (
                    <button key={d} onClick={() => setGState(x => ({ ...x, date: d, time: null }))}
                      style={{ flex: 'none', width: 52, height: 58, border: `1px solid ${a ? C.ink : C.line2}`, borderRadius: 12, background: a ? C.ink : '#FFFFFF', color: a ? '#FFFFFF' : C.ink, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, padding: 0 }}>
                      <span style={{ fontSize: 11, opacity: 0.75 }}>{d === clock.today ? 'วันนี้' : DOW[od.getUTCDay()]}</span>
                      <span style={{ fontSize: 16, fontWeight: 600, lineHeight: 1 }}>{od.getUTCDate()}</span>
                    </button>
                  );
                })}
              </div>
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
              <span style={h}>โซนที่นั่งที่ต้องการ</span>
              <Chips items={ZONES} active={z => g.zone === z} onPick={z => setG('zone', z)} />
              <span style={{ fontSize: 12, color: C.muted }}>ร้านจะจัดให้ตามที่ขอให้มากที่สุด แต่ไม่สามารถรับประกันได้</span>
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
              <span style={{ fontWeight: 600, fontSize: 24, lineHeight: 1.2 }}>ข้อมูลผู้จอง</span>
              <span style={{ fontSize: 13, color: C.muted }}>{g.pax} ท่าน · {when}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label style={lbl}>ชื่อ<input value={g.first} onChange={e => setG('first', e.target.value)} autoComplete="given-name" maxLength={60} style={input} /></label>
              <label style={lbl}>นามสกุล<input value={g.last} onChange={e => setG('last', e.target.value)} autoComplete="family-name" maxLength={60} style={input} /></label>
            </div>
            <div style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 500 }}>เบอร์มือถือ</span>
              <div style={{ display: 'flex', gap: 6, overflowX: 'auto', overflowY: 'hidden', minHeight: 44, paddingBottom: 8 }}>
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
            <label style={lbl}>อีเมล<input value={g.email} onChange={e => setG('email', e.target.value)} type="email" autoComplete="email" placeholder="ไม่บังคับ" maxLength={120} style={input} /></label>
            {/* Honeypot for bots: hidden from people, must stay empty. */}
            <input value={honeypot} onChange={e => setHoneypot(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" style={{ position: 'absolute', left: -9999, width: 1, height: 1, opacity: 0 }} />
            <Section>
              <span style={h}>ส่งการยืนยันทาง</span>
              <Chips items={CONTACTS} active={z => g.contact === z} onPick={z => setG('contact', z)} />
            </Section>
            <Section>
              <span style={h}>ข้อจำกัดด้านอาหาร</span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {DIETS.map(z => {
                  const a = g.diets.includes(z);
                  return (
                    <button key={z} onClick={() => setG('diets', a ? g.diets.filter(x => x !== z) : [...g.diets, z])} aria-pressed={a}
                      style={{ minHeight: 44, padding: '0 14px', borderRadius: 22, fontSize: 13, cursor: 'pointer', border: `1px solid ${a ? C.teal : C.line2}`, background: a ? '#D3E6E2' : '#FFFFFF', color: a ? '#1E5E57' : C.ink, whiteSpace: 'nowrap' }}>{(a ? '✓ ' : '') + z}</button>
                  );
                })}
              </div>
            </Section>
            <label style={lbl}>คำขอพิเศษ
              <textarea value={g.note} onChange={e => setG('note', e.target.value)} rows={3} maxLength={500} placeholder="เค้กวันเกิด เก้าอี้เด็ก ทางลาดรถเข็น…" style={{ border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 12, padding: '12px 14px', fontSize: 15, resize: 'none', color: C.ink }} />
            </label>
            <button onClick={() => setG('agree', !g.agree)} aria-pressed={g.agree}
              style={{ display: 'flex', gap: 12, alignItems: 'flex-start', textAlign: 'left', border: `1px solid ${C.line2}`, borderRadius: 12, background: C.bg, padding: 14, cursor: 'pointer', color: C.ink }}>
              <span style={{ flex: 'none', width: 22, height: 22, borderRadius: 6, border: `1.5px solid ${C.ink}`, background: g.agree ? C.ink : '#FFFFFF', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13 }}>{g.agree ? '✓' : ''}</span>
              <span style={{ fontSize: 13, lineHeight: 1.6 }}>ยอมรับเงื่อนไขการจอง: ร้านถือโต๊ะให้ 15 นาทีหลังเวลาจอง หากต้องการยกเลิกหรือเปลี่ยนแปลง กรุณาแจ้งร้านล่วงหน้าอย่างน้อย 24 ชั่วโมง และยินยอมให้ร้านใช้ชื่อและเบอร์ติดต่อเพื่อจัดการการจองนี้</span>
            </button>
          </>
        )}

        {g.step === 4 && (
          <>
            <div style={{ display: 'grid', gap: 10, justifyItems: 'center', textAlign: 'center', paddingTop: 8 }}>
              <span style={{ width: 60, height: 60, borderRadius: 30, background: C.teal, color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26 }}>✓</span>
              <span style={{ fontWeight: 600, fontSize: 26, lineHeight: 1.2 }}>จองโต๊ะสำเร็จ</span>
              <span style={{ fontSize: 13, color: C.muted, lineHeight: 1.6 }}>ร้านจะส่งรายละเอียดโต๊ะให้ทาง {g.contact} ก่อนวันที่มาใช้บริการ</span>
            </div>
            <div style={{ border: `1px solid ${C.line}`, borderRadius: 14, padding: '4px 16px' }}>
              {confirmRows.map(([k, v]) => (
                <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '11px 0', borderBottom: `1px solid ${C.grid}`, fontSize: 13 }}>
                  <span style={{ color: C.muted, whiteSpace: 'nowrap' }}>{k}</span><span style={{ fontWeight: 500, textAlign: 'right' }}>{v}</span>
                </div>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button onClick={() => g.time != null && downloadIcs(g.no, g.date, g.time, g.pax)} style={outlineBtn}>เพิ่มในปฏิทิน</button>
              <a href={MAPS_URL} target="_blank" rel="noopener noreferrer" style={outlineBtn}>เส้นทาง</a>
            </div>
            <div style={{ fontSize: 12, color: C.muted, lineHeight: 1.6, background: C.bg, borderRadius: 12, padding: 14 }}>
              {ADDRESS}<br />ต้องการเปลี่ยนแปลงการจอง กรุณาติดต่อร้านทาง LINE หรือโทรศัพท์
            </div>
          </>
        )}
      </div>

      <div style={{ flex: 'none', borderTop: `1px solid ${C.line}`, padding: '12px 20px calc(16px + env(safe-area-inset-bottom))', display: 'grid', gap: 8, background: '#FFFFFF' }}>
        {g.step !== 4 && (
          <div style={{ fontSize: 12, color: C.muted }}>{`${g.pax} ท่าน · ${fmtD(g.date)}${g.time != null ? ' · ' + hm(g.time) : ''}`}</div>
        )}
        <button onClick={() => btn.on && btn.act()} disabled={!btn.on}
          style={{ border: 0, borderRadius: 14, minHeight: 52, fontSize: 15, fontWeight: 600, cursor: btn.on ? 'pointer' : 'not-allowed', background: btn.on ? (g.step === 4 ? C.ink : C.accent) : C.disabled, color: '#FFFFFF' }}>{btn.label}</button>
      </div>
    </>
  );
}
