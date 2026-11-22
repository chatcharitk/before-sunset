// Public booking flow (served at /book). Talks only to the public API; never sees other guests' data.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { GuestState, Zone } from '../types';
import { api, type GuestAreas, type Slot } from '../api';
import { C, MONO, chip } from '../lib/constants';
import { GUEST_DAYS, GUEST_LEAD_MIN, GUEST_MAX_PAX, GUEST_SLOTS, ONLINE_LAST, ONLINE_OPEN, STAY, ZONES, ZONE_COLOR, ZONE_INFO, ZONE_NAME } from '../../shared/rules';
import { DIET_OPTIONS, HALAL_EN, HALAL_TH, SPICE_OPTIONS, TERMS, VENUE } from '../../shared/venue';
import { addD, clock, fmtD, fmtDLong, hm } from '../lib/time';
import MonthCalendar from '../components/MonthCalendar';
import VenueArt from './VenueArt';

const OCCASIONS = ['ไม่มี', 'วันเกิด', 'ครบรอบ', 'ธุรกิจ', 'ดินเนอร์คู่รัก'];
/** Country calling codes for the picker: Thailand first, then neighbours and the most common visitors, then A–Z. */
const COUNTRIES: [iso: string, name: string, code: string][] = [
  ['TH', 'ไทย · Thailand', '+66'],
  ['CN', 'China', '+86'], ['JP', 'Japan', '+81'], ['KR', 'South Korea', '+82'], ['SG', 'Singapore', '+65'], ['MY', 'Malaysia', '+60'],
  ['HK', 'Hong Kong', '+852'], ['TW', 'Taiwan', '+886'], ['VN', 'Vietnam', '+84'], ['ID', 'Indonesia', '+62'], ['PH', 'Philippines', '+63'],
  ['LA', 'Laos', '+856'], ['KH', 'Cambodia', '+855'], ['MM', 'Myanmar', '+95'], ['IN', 'India', '+91'],
  ['US', 'United States', '+1'], ['GB', 'United Kingdom', '+44'], ['AU', 'Australia', '+61'],
  ['AE', 'United Arab Emirates', '+971'], ['AT', 'Austria', '+43'], ['BE', 'Belgium', '+32'], ['BR', 'Brazil', '+55'], ['CA', 'Canada', '+1'],
  ['CH', 'Switzerland', '+41'], ['CZ', 'Czechia', '+420'], ['DE', 'Germany', '+49'], ['DK', 'Denmark', '+45'], ['ES', 'Spain', '+34'],
  ['FI', 'Finland', '+358'], ['FR', 'France', '+33'], ['GR', 'Greece', '+30'], ['IE', 'Ireland', '+353'], ['IL', 'Israel', '+972'],
  ['IT', 'Italy', '+39'], ['MO', 'Macau', '+853'], ['MX', 'Mexico', '+52'], ['NL', 'Netherlands', '+31'], ['NO', 'Norway', '+47'],
  ['NZ', 'New Zealand', '+64'], ['PL', 'Poland', '+48'], ['PT', 'Portugal', '+351'], ['QA', 'Qatar', '+974'], ['RU', 'Russia', '+7'],
  ['SA', 'Saudi Arabia', '+966'], ['SE', 'Sweden', '+46'], ['TR', 'Türkiye', '+90'], ['ZA', 'South Africa', '+27'],
];
/** Flag emoji from a two-letter country code. */
const flag = (iso: string) => String.fromCodePoint(...[...iso].map(c => 0x1f1e6 + c.charCodeAt(0) - 65));
const CONTACTS = ['LINE', 'WhatsApp', 'Email', 'Facebook'];
const STEPS: GuestState['step'][] = [1, 2, 3, 4];
const STEP_NAMES = { 1: 'จำนวนและเวลา', 2: 'เลือกโซน', 3: 'ข้อมูลผู้จอง', 4: 'ส่งการจองแล้ว' } as const;

const input: CSSProperties = { minHeight: 48, border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 12, padding: '0 14px', fontSize: 15, color: C.ink, width: '100%' };
const lbl: CSSProperties = { display: 'grid', gap: 6, fontSize: 13, fontWeight: 500 };
const h = { fontSize: 14, fontWeight: 600 } as const;
const round = { width: 44, height: 44, borderRadius: 22, border: `1px solid ${C.line2}`, background: '#FFFFFF', fontSize: 18, cursor: 'pointer' } as const;
const outlineBtn = { minHeight: 48, border: `1px solid ${C.line2}`, borderRadius: 12, background: '#FFFFFF', fontSize: 14, cursor: 'pointer', color: C.ink, display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' } as const;
const baht = (n: number) => '฿' + n.toLocaleString('en-US');

/** Today is bookable only while some slot is still ahead of the online lead time. */
const todayOpen = () => GUEST_SLOTS.some(t => t > clock.now + GUEST_LEAD_MIN);
const firstDay = () => (todayOpen() ? clock.today : addD(clock.today, 1));

export const blankG = (): GuestState => ({ step: 1, pax: 2, date: firstDay(), time: null, zone: null, occasion: 'ไม่มี', first: '', last: '', cc: '+66', phone: '', email: '', contact: 'LINE', diets: [], spice: '', note: '', agree: false, submitting: false, error: null, no: '', minSpend: null });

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
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Before Sunset//Booking//TH', 'BEGIN:VEVENT', `UID:${no}@beforesunset`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`, `DTSTART:${fmt(time)}`, `DTEND:${fmt(time + STAY)}`,
    `SUMMARY:${VENUE.name} · ${pax} ท่าน`, `DESCRIPTION:เลขที่จอง ${no}`, `LOCATION:${(VENUE.address || VENUE.name).replace(/,/g, '\\,')}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  a.download = `${no}.ics`; a.click(); URL.revokeObjectURL(a.href);
}

/** Photo of the view from an area (public/areas/<zone>.jpg); hidden until the restaurant sends one. */
function AreaPhoto({ zone }: { zone: Zone }) {
  const [ok, setOk] = useState(true);
  useEffect(() => setOk(true), [zone]);
  return ok ? <img src={`/areas/${zone}.jpg`} alt={`วิวจาก ${ZONE_NAME[zone]}`} onError={() => setOk(false)} style={{ width: '100%', height: 170, objectFit: 'cover', borderRadius: 12, flex: 'none' }} /> : null;
}

export default function GuestFlow() {
  const [g, setGState] = useState<GuestState>(blankG);
  const setG = <K extends keyof GuestState>(k: K, v: GuestState[K]) => setGState(x => ({ ...x, [k]: v }));
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [info, setInfo] = useState<GuestAreas | null>(null);
  /** Area the plan is zoomed to (can be a full one, just to look). */
  const [focus, setFocus] = useState<Zone | null>(null);
  const [heroOk, setHeroOk] = useState(true);
  const [honeypot, setHoneypot] = useState('');
  /** Country picked for the phone number (two share +1, so the code alone isn't enough). */
  const [iso, setIso] = useState('TH');

  useEffect(() => {
    let cancelled = false;
    setSlots(null);
    api.availability(g.date, g.pax).then(r => { if (!cancelled) setSlots(r.slots); }).catch(() => { if (!cancelled) setSlots([]); });
    return () => { cancelled = true; };
  }, [g.date, g.pax]);

  const loadTables = () => {
    if (g.time == null) return;
    setInfo(null);
    api.guestAreas(g.date, g.time, g.pax).then(setInfo).catch(e => setGState(x => ({ ...x, error: (e as Error).message })));
  };
  useEffect(() => { if (g.step === 2) loadTables(); }, [g.step, g.date, g.time, g.pax]); // eslint-disable-line react-hooks/exhaustive-deps

  const avail = slots ? slots.filter(s => s.ok).length : 0;
  const when = `${fmtD(g.date)} · ${g.time != null ? hm(g.time) : '—'}`;
  const fullName = (g.first + ' ' + g.last).trim();
  const zone = g.zone;
  const area = zone && info ? info.areas.find(a => a.zone === zone) : undefined;
  /** Minimum Spending to show (0 / unknown = none). */
  const price = area?.price ? area.price : null;
  const pickArea = (z: Zone) => {
    setFocus(z);
    if (info?.areas.find(a => a.zone === z)?.ok) setG('zone', z);
  };

  const submit = async () => {
    setGState(x => ({ ...x, submitting: true, error: null }));
    try {
      const r = await api.guestBook({ date: g.date, time: g.time, pax: g.pax, zone: g.zone, first: g.first, last: g.last, cc: g.cc, phone: g.phone, email: g.email,
        contact: g.contact, occasion: g.occasion, diets: g.diets, spice: g.spice, note: g.note, agree: g.agree, website: honeypot });
      setGState(x => ({ ...x, step: 4, no: r.no, minSpend: r.status === 'pending' ? r.minSpend : null, submitting: false }));
    } catch (e) {
      const err = e as { status?: number; message: string };
      // Area filled up meanwhile: send the guest back to pick again.
      if (err.status === 409) setGState(x => ({ ...x, step: 2, zone: null, submitting: false, error: err.message }));
      else setGState(x => ({ ...x, submitting: false, error: err.message }));
    }
  };

  // Email is optional; when typed it must look like an address.
  const emailOk = !g.email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g.email.trim());
  const v3 = !!g.first.trim() && g.phone.replace(/\D/g, '').length >= 6 && emailOk && g.agree;
  let btn = { label: 'ถัดไป · เลือกโซน', on: g.time != null, act: () => { setFocus(null); setGState(x => ({ ...x, step: 2, zone: null, error: null })); } };
  if (g.step === 2) btn = { label: zone ? `ถัดไป · จอง ${ZONE_NAME[zone]}` : 'เลือกโซนที่ต้องการ', on: !!area?.ok, act: () => setGState(x => ({ ...x, step: 3, error: null })) };
  if (g.step === 3) btn = { label: g.submitting ? 'กำลังส่ง…' : 'ส่งการจอง', on: v3 && !g.submitting, act: () => { void submit(); } };
  if (g.step === 4) btn = { label: 'จองโต๊ะอีกครั้ง', on: true, act: () => setGState(blankG()) };

  const zoneText = zone ? ZONE_NAME[zone] : '';
  const confirmRows: [string, string][] = [['เลขที่จอง', g.no], ['สถานะ', g.minSpend != null ? 'สำรองที่นั่ง · รอชำระ' : 'ยืนยันแล้ว'], ['วันที่', fmtD(g.date)], ['เวลา', (g.time != null ? `${hm(g.time)}–${hm(g.time + STAY)}` : '') + ' · ถือที่นั่ง 15 นาที'], ['จำนวน', `${g.pax} ท่าน`], ['โซน', zoneText], ['ชื่อ', fullName]];
  const back = g.step === 2 || g.step === 3;

  return (
    <>
      <div style={{ flex: 'none', display: 'grid', gap: 10, padding: '12px 20px', borderBottom: `1px solid ${C.grid}` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 32 }}>
          {back && (
            <button onClick={() => setGState(x => ({ ...x, step: (x.step - 1) as GuestState['step'], error: null }))} aria-label="ย้อนกลับ" style={{ width: 32, height: 32, borderRadius: 16, border: `1px solid ${C.line2}`, background: '#FFFFFF', cursor: 'pointer', fontSize: 15 }}>‹</button>
          )}
          <div style={{ display: 'grid', lineHeight: 1.25 }}>
            <span style={{ fontSize: 11, color: C.muted }}>{VENUE.tagline}</span>
            <span style={{ fontSize: 15, fontWeight: 600 }}>{VENUE.name}</span>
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
              <h1 style={{ margin: 0, fontWeight: 600, fontSize: 24, lineHeight: 1.2 }}>จองที่นั่ง</h1>
              <span style={{ fontSize: 13, color: C.muted, lineHeight: 1.6 }}>{VENUE.tagline}<br />รับจองออนไลน์ {hm(ONLINE_OPEN)}–{hm(ONLINE_LAST)} · ใช้ที่นั่งได้ {STAY / 60} ชั่วโมง · มาคนเดียวก็จองได้</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={h}>จำนวนลูกค้า</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <button onClick={() => setGState(x => ({ ...x, pax: Math.max(1, x.pax - 1), time: null }))} aria-label="ลดจำนวน" style={round}>−</button>
                <span style={{ fontWeight: 600, fontSize: 22, minWidth: 24, textAlign: 'center' }}>{g.pax}</span>
                <button onClick={() => setGState(x => ({ ...x, pax: Math.min(GUEST_MAX_PAX, x.pax + 1), time: null }))} aria-label="เพิ่มจำนวน" style={round}>+</button>
              </div>
            </div>
            {g.pax >= GUEST_MAX_PAX && <span style={{ fontSize: 12, color: C.muted, marginTop: -12, lineHeight: 1.6 }}>จองออนไลน์ได้สูงสุด {GUEST_MAX_PAX} ท่าน · กลุ่มใหญ่กว่านี้ กรุณาติดต่อร้าน{VENUE.line ? <> ทาง <a href={VENUE.line} target="_blank" rel="noopener noreferrer" style={{ color: C.ink }}>LINE</a></> : ''}</span>}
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
              <span style={{ fontWeight: 600, fontSize: 24, lineHeight: 1.2 }}>เลือกโซน</span>
              <span style={{ fontSize: 13, color: C.muted }}>{g.pax} ท่าน · {when}{info?.holiday ? ' · ราคาวันหยุด/เทศกาล' : ''}</span>
            </div>
            {!info ? <span style={{ fontSize: 13, color: C.muted }}>กำลังโหลดผังร้าน…</span> : (
              <>
                <VenueArt info={info} focus={focus} picked={zone} onArea={pickArea} />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: -10 }}>
                  <span style={{ fontSize: 12, color: C.muted, lineHeight: 1.5 }}>แตะโซนบนผังหรือด้านล่างเพื่อซูมดู · ร้านจะจัดโต๊ะให้ในโซนที่เลือก</span>
                  {focus && <button onClick={() => setFocus(null)} style={{ flex: 'none', border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 16, padding: '6px 12px', fontSize: 12, cursor: 'pointer', color: C.ink }}>ดูทั้งร้าน</button>}
                </div>
                {focus && <AreaPhoto zone={focus} />}
                <div style={{ display: 'grid', gap: 8 }}>
                  {ZONES.map(z => {
                    const a = info.areas.find(x => x.zone === z)!, on = zone === z;
                    return (
                      <button key={z} onClick={() => pickArea(z)} aria-pressed={on}
                        style={{ display: 'flex', gap: 12, alignItems: 'center', textAlign: 'left', borderStyle: 'solid', borderWidth: on ? 2 : 1, borderColor: on ? ZONE_COLOR[z] : C.line, borderRadius: 14, background: on ? ZONE_COLOR[z] + '12' : '#FFFFFF', padding: on ? '11px 13px' : '12px 14px', cursor: 'pointer', color: C.ink, opacity: a.ok ? 1 : 0.6 }}>
                        <span style={{ flex: 'none', width: 10, alignSelf: 'stretch', borderRadius: 5, background: ZONE_COLOR[z] }} />
                        <span style={{ flex: 1, display: 'grid', gap: 3 }}>
                          <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
                            <span style={{ fontSize: 15, fontWeight: 600 }}>{ZONE_NAME[z]}</span>
                            <span style={{ fontSize: 12, fontWeight: 600, color: a.ok ? C.teal : C.muted, whiteSpace: 'nowrap' }}>{a.ok ? (on ? '✓ เลือกแล้ว' : 'ว่าง') : a.why}</span>
                          </span>
                          <span style={{ fontSize: 12, color: C.muted, lineHeight: 1.5 }}>{ZONE_INFO[z]}</span>
                          {a.ok && a.price ? <span style={{ fontSize: 12 }}>ยอดใช้จ่ายขั้นต่ำ <b style={{ fontFamily: MONO }}>{baht(a.price)}</b></span> : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </>
        )}

        {g.step === 3 && (
          <>
            <div style={{ display: 'grid', gap: 4 }}>
              <span style={{ fontWeight: 600, fontSize: 24, lineHeight: 1.2 }}>ข้อมูลผู้จอง</span>
              <span style={{ fontSize: 13, color: C.muted }}>{g.pax} ท่าน · {when} · {zoneText}{price != null ? ` · ขั้นต่ำ ${baht(price)}` : ''}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label style={lbl}>ชื่อ<input value={g.first} onChange={e => setG('first', e.target.value)} autoComplete="given-name" maxLength={60} style={input} /></label>
              <label style={lbl}>นามสกุล<input value={g.last} onChange={e => setG('last', e.target.value)} autoComplete="family-name" maxLength={60} style={input} /></label>
            </div>
            <div style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 500 }}>เบอร์มือถือ</span>
              <div style={{ display: 'flex', gap: 6 }}>
                {/* The native picker (a scrolling wheel on phones) sits invisibly over a compact flag + code button. */}
                <label style={{ position: 'relative', flex: 'none', minHeight: 48, display: 'flex', alignItems: 'center', gap: 6, padding: '0 10px 0 12px', border: `1px solid ${C.line2}`, borderRadius: 12, background: C.bg, fontSize: 15, cursor: 'pointer' }}>
                  <span style={{ fontSize: 20, lineHeight: 1 }}>{flag(iso)}</span>
                  <span style={{ fontFamily: MONO }}>{g.cc}</span>
                  <span style={{ fontSize: 10, color: C.muted }}>▼</span>
                  <select value={iso} aria-label="รหัสประเทศ" onChange={e => { const c = COUNTRIES.find(x => x[0] === e.target.value)!; setIso(c[0]); setG('cc', c[2]); }}
                    style={{ position: 'absolute', inset: 0, opacity: 0, width: '100%', height: '100%', cursor: 'pointer', fontSize: 16 }}>
                    {COUNTRIES.map(([i, n, c]) => <option key={i} value={i}>{flag(i)} {n} ({c})</option>)}
                  </select>
                </label>
                <input value={g.phone} onChange={e => setG('phone', e.target.value.replace(/[^\d\s-]/g, '').slice(0, 20))} inputMode="tel" autoComplete="tel-national" placeholder={iso === 'TH' ? '081 234 5678' : 'Phone number'} style={{ ...input, fontFamily: MONO }} />
              </div>
            </div>
            <label style={lbl}><span>อีเมล <span style={{ color: C.muted, fontWeight: 400 }}>(ไม่บังคับ) · ใส่ไว้เพื่อรับอีเมลยืนยัน</span></span>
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
              <span style={{ width: 60, height: 60, borderRadius: 30, background: g.minSpend != null ? '#7A5BA6' : C.teal, color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26 }}>✓</span>
              <span style={{ fontWeight: 600, fontSize: 26, lineHeight: 1.2 }}>{g.minSpend != null ? 'สำรองที่นั่งแล้ว' : 'จองเรียบร้อย'}</span>
              <span style={{ fontSize: 13, color: C.muted, lineHeight: 1.6 }}>{g.minSpend != null ? 'การจองจะได้รับการยืนยันเมื่อร้านได้รับยอดใช้จ่ายขั้นต่ำ' : `แล้วพบกันที่ ${VENUE.name}`}<br />ร้านจะจัดโต๊ะให้ในโซน {zoneText}</span>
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
                <span style={{ fontSize: 12, lineHeight: 1.6 }}>โอนแล้วกรุณาส่งสลิปพร้อมเลขที่จอง <b>{g.no}</b> ให้ร้านทาง LINE</span>
                {VENUE.line && <a href={VENUE.line} target="_blank" rel="noopener noreferrer" style={outlineBtn}>ส่งสลิปทาง LINE</a>}
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button onClick={() => g.time != null && downloadIcs(g.no, g.date, g.time, g.pax)} style={outlineBtn}>เพิ่มในปฏิทิน</button>
              {VENUE.maps ? <a href={VENUE.maps} target="_blank" rel="noopener noreferrer" style={outlineBtn}>แผนที่ร้าน</a> : VENUE.line ? <a href={VENUE.line} target="_blank" rel="noopener noreferrer" style={outlineBtn}>ติดต่อร้านทาง LINE</a> : null}
            </div>
            {(VENUE.address || VENUE.phone || VENUE.line) && (
              <div style={{ fontSize: 12, color: C.muted, lineHeight: 1.7, background: C.bg, borderRadius: 12, padding: 14 }}>
                {VENUE.address && <>{VENUE.address}<br /></>}
                {[VENUE.phone && <span key="t">โทร <a href={VENUE.tel} style={{ color: C.ink }}>{VENUE.phone}</a></span>, VENUE.line && <a key="l" href={VENUE.line} target="_blank" rel="noopener noreferrer" style={{ color: C.ink }}>LINE</a>]
                  .filter(Boolean).flatMap((x, i) => (i ? [' · ', x] : [x]))}
              </div>
            )}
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
