import type { CSSProperties, ReactNode } from 'react';
import type { Booking, GuestState } from '../types';
import { CONFIG } from '../config';
import { store, useApp } from '../store';
import { C, CAP, MONO, chip } from '../lib/constants';
import { blankG } from '../lib/seed';
import { DOW, NOW, SLOTS, TODAY, addD, d2o, durDefault, fmtB, fmtD, hm } from '../lib/time';

const ZONES = ['ไม่ระบุ', 'ชั้น 1 · กลางแจ้งริมน้ำ', 'ชั้น 1 · ในร่ม', 'ชั้น 2 · ระเบียง', 'ชั้น 2 · ในร่ม'];
const OCCASIONS = ['ไม่มี', 'วันเกิด', 'ครบรอบ', 'ธุรกิจ', 'ดินเนอร์คู่รัก'];
const CCS = ['+66', '+44', '+1', '+86', '+81', '+33', '+49', '+61'];
const CONTACTS = ['LINE', 'WhatsApp', 'อีเมล', 'SMS'];
const DIETS = ['มังสวิรัติ', 'วีแกน', 'แพ้อาหารทะเล', 'แพ้ถั่ว', 'ไม่ทานกลูเตน', 'ฮาลาล', 'ไม่ทานหมู'];
const STEP_NAMES = { 1: 'จำนวนและเวลา', 2: 'ข้อมูลผู้จอง', 3: 'ชำระมัดจำ', 4: 'ยืนยันแล้ว' } as const;
const JUMPS: [GuestState['step'], string][] = [[1, 'จำนวนและเวลา'], [2, 'ข้อมูลผู้จอง'], [3, 'ชำระมัดจำ'], [4, 'ยืนยันการจอง']];

const input: CSSProperties = { minHeight: 48, border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 12, padding: '0 14px', fontSize: 15, color: C.ink, width: '100%' };
const lbl: CSSProperties = { display: 'grid', gap: 6, fontSize: 13, fontWeight: 500 };
const h = { fontSize: 14, fontWeight: 600 } as const;
const round = { width: 44, height: 44, borderRadius: 22, border: `1px solid ${C.line2}`, background: '#FFFFFF', fontSize: 18, cursor: 'pointer' } as const;
const payName = (k: GuestState['pay']) => (k === 'promptpay' ? 'พร้อมเพย์' : 'บัตร');

/** Prefilled sample used when jumping straight to a later step from the side menu. */
const demoG = (): GuestState => ({ ...blankG(), pax: 4, date: addD(TODAY, 2), time: 1140, zone: 'ชั้น 1 · กลางแจ้งริมน้ำ', occasion: 'วันเกิด', first: 'พลอย', last: 'ศรีสุข', phone: '81 234 5678', email: 'ploy.s@mail.com', contact: 'LINE', diets: ['แพ้อาหารทะเล'], agree: true, slip: true });

function Chips({ items, active, onPick }: { items: string[]; active: (v: string) => boolean; onPick: (v: string) => void }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {items.map(z => {
        const c = chip(active(z));
        return <button key={z} onClick={() => onPick(z)} style={{ minHeight: 44, padding: '0 14px', borderRadius: 22, fontSize: 13, cursor: 'pointer', border: `1px solid ${c.borderColor}`, background: c.background, color: c.color, whiteSpace: 'nowrap' }}>{z}</button>;
      })}
    </div>
  );
}

const Section = ({ children }: { children: ReactNode }) => <div style={{ display: 'grid', gap: 8 }}>{children}</div>;

export default function GuestBooking() {
  const s = useApp();
  const g = s.g;
  const setG = <K extends keyof GuestState>(k: K, v: GuestState[K]) => store.setState(x => ({ g: { ...x.g, [k]: v } }));
  const dep = CONFIG.depositPerGuest, depTotal = dep * g.pax, gDur = durDefault(g.pax);
  const slotOk = (t: number) => !(g.date === TODAY && t <= NOW + 30) && store.peak(g.date, t, t + gDur) + g.pax <= CAP;
  const avail = SLOTS.filter(slotOk).length;
  const steps: GuestState['step'][] = dep > 0 ? [1, 2, 3, 4] : [1, 2, 4];
  const days = Array.from({ length: 10 }, (_, i) => addD(TODAY, i));
  const when = `${fmtD(g.date)} · ${g.time != null ? hm(g.time) : '—'}`;
  const fullName = (g.first + ' ' + g.last).trim();

  const submit = (method: string) => {
    const x = store.state.g; const no = store.nextNo(x.date);
    const note = [x.occasion !== 'ไม่มี' ? x.occasion : '', x.zone !== 'ไม่ระบุ' ? 'ขอ' + x.zone : '', x.diets.join(', '), x.note].filter(Boolean).join(' · ');
    const nb: Booking = { id: no, no, date: x.date, name: (x.first + ' ' + x.last).trim(), pax: x.pax, start: x.time!, dur: durDefault(x.pax), channel: 'Online', phone: x.cc + ' ' + x.phone, note, tables: [], status: 'confirmed', deposit: dep > 0 ? { amt: dep * x.pax, method } : null };
    store.setState(st => ({ bookings: [...st.bookings, nb], g: { ...st.g, step: 4, no, paying: false } }));
  };

  const v2 = !!g.first.trim() && g.phone.trim().length >= 6 && g.agree;
  const v3 = g.pay === 'promptpay' ? g.slip : g.cnum.replace(/\D/g, '').length >= 15 && g.cexp.length >= 4 && g.ccvc.length >= 3;
  let btn = { label: 'ถัดไป', on: g.time != null, act: () => setG('step', 2) };
  if (g.step === 2) btn = { label: dep > 0 ? 'ถัดไป · ชำระมัดจำ' : 'ยืนยันการจอง', on: v2, act: () => (dep > 0 ? setG('step', 3) : submit('—')) };
  if (g.step === 3) btn = {
    label: g.paying ? 'กำลังดำเนินการ…' : g.pay === 'promptpay' ? (g.slip ? `ชำระแล้ว ${fmtB(depTotal)}` : 'อัปโหลดสลิปเพื่อดำเนินการต่อ') : `ชำระ ${fmtB(depTotal)}`,
    on: v3 && !g.paying,
    // Payment is simulated; replace with the payment provider's confirmation callback.
    act: () => { setG('paying', true); setTimeout(() => submit(payName(g.pay)), 1100); },
  };
  if (g.step === 4) btn = { label: 'จองโต๊ะอีกครั้ง', on: true, act: () => store.setState({ g: blankG() }) };

  const confirmRows: [string, string][] = [['เลขที่จอง', g.no], ['วันที่', fmtD(g.date)], ['เวลา', (g.time != null ? hm(g.time) : '') + ' · ถือโต๊ะ 15 นาที'], ['จำนวน', `${g.pax} ท่าน`], ['โซน', g.zone], ['ชื่อ', fullName], ['ยืนยันทาง', g.contact]];
  if (dep > 0) confirmRows.push(['มัดจำที่ชำระ', `${fmtB(depTotal)} · ${payName(g.pay)}`]);

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: 24, display: 'flex', justifyContent: 'center', gap: 44, alignItems: 'flex-start', flexWrap: 'wrap' }}>
      {/* phone frame */}
      <div style={{ width: 390, height: 812, border: `10px solid ${C.ink}`, borderRadius: 52, overflow: 'hidden', background: '#FFFFFF', display: 'flex', flexDirection: 'column', flex: 'none' }}>
        <div style={{ height: 40, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 26px', fontSize: 13, fontWeight: 600 }}>
          <span>9:41</span><span style={{ width: 96, height: 26, borderRadius: 14, background: C.ink }} /><span style={{ fontFamily: MONO, fontSize: 11 }}>5G ▮▮▮</span>
        </div>
        <div style={{ flex: 'none', display: 'grid', gap: 10, padding: '6px 20px 12px', borderBottom: `1px solid ${C.grid}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 32 }}>
            {(g.step === 2 || g.step === 3) && (
              <button onClick={() => setG('step', (g.step - 1) as GuestState['step'])} style={{ width: 32, height: 32, borderRadius: 16, border: `1px solid ${C.line2}`, background: '#FFFFFF', cursor: 'pointer', fontSize: 15 }}>‹</button>
            )}
            <div style={{ display: 'grid', lineHeight: 1.25 }}>
              <span style={{ fontSize: 11, color: C.muted }}>ร้านอาหารริมน้ำ วิววัดอรุณ</span>
              <span style={{ fontSize: 15, fontWeight: 600 }}>Eat Sight Story</span>
            </div>
            <span style={{ marginLeft: 'auto', fontSize: 12, whiteSpace: 'nowrap', display: 'flex', gap: 4 }}><b>ไทย</b><span style={{ color: C.faint }}>· EN</span></span>
          </div>
          <div style={{ display: 'grid', gap: 6 }}>
            <div style={{ display: 'flex', gap: 4 }}>{steps.map(i => <span key={i} style={{ flex: 1, height: 3, borderRadius: 2, background: i <= g.step ? C.accent : C.line }} />)}</div>
            <span style={{ fontSize: 12, color: C.muted }}>ขั้นตอน {steps.indexOf(g.step) + 1} จาก {steps.length} · {STEP_NAMES[g.step]}</span>
          </div>
        </div>

        <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: '16px 20px 20px', display: 'flex', flexDirection: 'column', gap: 20 }}>
          {g.step === 1 && (
            <>
              <div style={{ height: 150, flex: 'none', borderRadius: 16, background: 'repeating-linear-gradient(135deg,#ECEAE5 0 10px,#F4F3F0 10px 20px)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: MONO, fontSize: 11, color: C.faint }}>photo · วิววัดอรุณยามเย็น</div>
              <div style={{ display: 'grid', gap: 4 }}>
                <span style={{ fontWeight: 600, fontSize: 24, lineHeight: 1.2 }}>จองโต๊ะ</span>
                <span style={{ fontSize: 13, color: C.muted, lineHeight: 1.6 }}>อาหารไทยริมแม่น้ำเจ้าพระยา วิววัดอรุณ · เปิดทุกวัน 11:00–22:00</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={h}>จำนวนลูกค้า</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <button onClick={() => store.setState(x => ({ g: { ...x.g, pax: Math.max(1, x.g.pax - 1) } }))} style={round}>−</button>
                  <span style={{ fontWeight: 600, fontSize: 22, minWidth: 24, textAlign: 'center' }}>{g.pax}</span>
                  <button onClick={() => store.setState(x => ({ g: { ...x.g, pax: Math.min(12, x.g.pax + 1), time: null } }))} style={round}>+</button>
                </div>
              </div>
              <Section>
                <span style={h}>วันที่</span>
                <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
                  {days.map(d => {
                    const a = g.date === d, od = d2o(d);
                    return (
                      <button key={d} onClick={() => store.setState(x => ({ g: { ...x.g, date: d, time: null } }))}
                        style={{ flex: 'none', width: 52, height: 58, border: `1px solid ${a ? C.ink : C.line2}`, borderRadius: 12, background: a ? C.ink : '#FFFFFF', color: a ? '#FFFFFF' : C.ink, cursor: 'pointer', display: 'grid', justifyItems: 'center', alignContent: 'center', gap: 2, padding: 0 }}>
                        <span style={{ fontSize: 11, opacity: 0.75 }}>{d === TODAY ? 'วันนี้' : DOW[od.getUTCDay()]}</span>
                        <span style={{ fontSize: 16, fontWeight: 600, lineHeight: 1 }}>{od.getUTCDate()}</span>
                      </button>
                    );
                  })}
                </div>
              </Section>
              <Section>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <span style={h}>เวลา · {fmtD(g.date)}</span>
                  <span style={{ fontSize: 12, color: C.muted }}>{avail ? `ว่าง ${avail} ช่วงเวลา` : 'เต็มแล้ว'}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6 }}>
                  {SLOTS.map(t => {
                    const ok = slotOk(t), c = chip(g.time === t);
                    return (
                      <button key={t} onClick={() => ok && setG('time', t)} disabled={!ok}
                        style={{ minHeight: 44, border: `1px solid ${c.borderColor}`, borderRadius: 10, fontFamily: MONO, fontSize: 13, cursor: 'pointer', background: c.background, color: c.color, opacity: ok ? 1 : 0.35, textDecoration: ok ? 'none' : 'line-through' }}>{hm(t)}</button>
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
                <label style={lbl}>ชื่อ<input value={g.first} onChange={e => setG('first', e.target.value)} autoComplete="given-name" style={input} /></label>
                <label style={lbl}>นามสกุล<input value={g.last} onChange={e => setG('last', e.target.value)} autoComplete="family-name" style={input} /></label>
              </div>
              <div style={{ display: 'grid', gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 500 }}>เบอร์มือถือ</span>
                <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
                  {CCS.map(c => {
                    const k = chip(g.cc === c);
                    return <button key={c} onClick={() => setG('cc', c)} style={{ flex: 'none', minHeight: 36, padding: '0 10px', borderRadius: 18, fontFamily: MONO, fontSize: 12, cursor: 'pointer', border: `1px solid ${k.borderColor}`, background: k.background, color: k.color }}>{c}</button>;
                  })}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <span style={{ flex: 'none', minHeight: 48, display: 'flex', alignItems: 'center', padding: '0 12px', border: `1px solid ${C.line2}`, borderRadius: 12, fontFamily: MONO, fontSize: 15, background: C.bg }}>{g.cc}</span>
                  <input value={g.phone} onChange={e => setG('phone', e.target.value)} inputMode="tel" autoComplete="tel-national" placeholder="81 234 5678" style={{ ...input, fontFamily: MONO }} />
                </div>
              </div>
              <label style={lbl}>อีเมล<input value={g.email} onChange={e => setG('email', e.target.value)} type="email" autoComplete="email" placeholder="สำหรับส่งใบเสร็จ" style={input} /></label>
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
                      <button key={z} onClick={() => setG('diets', a ? g.diets.filter(x => x !== z) : [...g.diets, z])}
                        style={{ minHeight: 44, padding: '0 14px', borderRadius: 22, fontSize: 13, cursor: 'pointer', border: `1px solid ${a ? C.teal : C.line2}`, background: a ? '#D3E6E2' : '#FFFFFF', color: a ? '#1E5E57' : C.ink, whiteSpace: 'nowrap' }}>{(a ? '✓ ' : '') + z}</button>
                    );
                  })}
                </div>
              </Section>
              <label style={lbl}>คำขอพิเศษ
                <textarea value={g.note} onChange={e => setG('note', e.target.value)} rows={3} placeholder="เค้กวันเกิด เก้าอี้เด็ก ทางลาดรถเข็น…" style={{ border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 12, padding: '12px 14px', fontSize: 15, resize: 'none', color: C.ink }} />
              </label>
              <button onClick={() => setG('agree', !g.agree)} aria-pressed={g.agree}
                style={{ display: 'flex', gap: 12, alignItems: 'flex-start', textAlign: 'left', border: `1px solid ${C.line2}`, borderRadius: 12, background: C.bg, padding: 14, cursor: 'pointer', color: C.ink }}>
                <span style={{ flex: 'none', width: 22, height: 22, borderRadius: 6, border: `1.5px solid ${C.ink}`, background: g.agree ? C.ink : '#FFFFFF', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13 }}>{g.agree ? '✓' : ''}</span>
                <span style={{ fontSize: 13, lineHeight: 1.6 }}>ยอมรับเงื่อนไขมัดจำและการยกเลิก: ยกเลิกฟรีก่อน 24 ชั่วโมง หากยกเลิกหลังจากนั้นหรือไม่มาตามนัด ร้านขอสงวนสิทธิ์ไม่คืนเงินมัดจำ</span>
              </button>
            </>
          )}

          {g.step === 3 && (
            <>
              <div style={{ display: 'grid', gap: 4 }}>
                <span style={{ fontWeight: 600, fontSize: 24, lineHeight: 1.2 }}>ชำระเงินมัดจำ</span>
                <span style={{ fontSize: 13, color: C.muted, lineHeight: 1.6 }}>มัดจำท่านละ {fmtB(dep)} เพื่อยืนยันโต๊ะ และจะหักออกจากค่าอาหารในวันที่มาใช้บริการ</span>
              </div>
              <div style={{ border: `1px solid ${C.line}`, borderRadius: 14, padding: '14px 16px', display: 'grid', gap: 10 }}>
                {[['วันเวลา', when], ['จำนวน', `${g.pax} ท่าน`], ['ชื่อผู้จอง', fullName || '—']].map(([k, v]) => (
                  <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span style={{ color: C.muted }}>{k}</span><span style={{ fontWeight: 500 }}>{v}</span></div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, paddingTop: 10, borderTop: `1px solid ${C.grid}` }}>
                  <span style={{ color: C.muted }}>{fmtB(dep)} × {g.pax} ท่าน</span>
                  <span style={{ fontFamily: MONO, fontSize: 16, fontWeight: 600 }}>{fmtB(depTotal)}</span>
                </div>
              </div>
              <Section>
                <span style={h}>ช่องทางชำระเงิน</span>
                {([['promptpay', 'พร้อมเพย์ QR', 'สแกนจ่ายผ่านแอปธนาคารใดก็ได้'], ['card', 'บัตรเครดิต / เดบิต', 'Visa · Mastercard · JCB · UnionPay']] as const).map(([k, t, sub]) => {
                  const a = g.pay === k;
                  return (
                    <button key={k} onClick={() => setG('pay', k)}
                      style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 60, border: `1.5px solid ${a ? C.ink : C.line2}`, borderRadius: 14, background: a ? C.bg : '#FFFFFF', padding: '0 16px', cursor: 'pointer', textAlign: 'left', color: C.ink }}>
                      <span style={{ flex: 'none', width: 18, height: 18, borderRadius: 9, border: `5px solid ${a ? C.accent : '#BDB9B1'}`, background: a ? C.accent : '#FFFFFF' }} />
                      <span style={{ display: 'grid', gap: 2 }}><span style={{ fontSize: 14, fontWeight: 600 }}>{t}</span><span style={{ fontSize: 12, color: C.muted }}>{sub}</span></span>
                    </button>
                  );
                })}
              </Section>
              {g.pay === 'promptpay' && (
                <div style={{ display: 'grid', justifyItems: 'center', gap: 10, border: `1px solid ${C.line}`, borderRadius: 14, padding: 18 }}>
                  <div style={{ width: 180, height: 180, borderRadius: 12, background: 'repeating-linear-gradient(45deg,#ECEAE5 0 6px,#F6F5F2 6px 12px)', border: `1px solid ${C.line2}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: C.faint, textAlign: 'center', padding: 10 }}>QR พร้อมเพย์<br />สร้างแยกต่อการจอง</div>
                  <span style={{ fontFamily: MONO, fontSize: 20, fontWeight: 600 }}>{fmtB(depTotal)}</span>
                  <span style={{ fontSize: 12, color: C.muted, textAlign: 'center' }}>Eat Sight Story · กรุณาชำระภายใน 15 นาที</span>
                  {!g.slip ? (
                    <button onClick={() => setG('slip', true)} style={{ width: '100%', minHeight: 48, border: '1.5px dashed #BDB9B1', borderRadius: 12, background: '#FFFFFF', fontSize: 14, cursor: 'pointer', color: C.ink }}>อัปโหลดสลิปการโอน</button>
                  ) : (
                    <div style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, minHeight: 48, borderRadius: 12, background: '#D3E6E2', padding: '0 14px', fontSize: 13, color: '#1E5E57' }}>
                      <span style={{ fontWeight: 600 }}>✓</span>
                      <span style={{ flex: 1, fontFamily: MONO, fontSize: 12 }}>slip_transfer.jpg</span>
                      <button onClick={() => setG('slip', false)} style={{ border: 0, background: 'transparent', color: '#1E5E57', fontSize: 12, cursor: 'pointer', textDecoration: 'underline' }}>ลบ</button>
                    </div>
                  )}
                </div>
              )}
              {g.pay === 'card' && (
                <div style={{ display: 'grid', gap: 10 }}>
                  <label style={lbl}>หมายเลขบัตร<input value={g.cnum} onChange={e => setG('cnum', e.target.value.replace(/[^\d ]/g, '').slice(0, 19))} inputMode="numeric" autoComplete="cc-number" placeholder="1234 5678 9012 3456" style={{ ...input, fontFamily: MONO }} /></label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <label style={lbl}>วันหมดอายุ<input value={g.cexp} onChange={e => setG('cexp', e.target.value.slice(0, 5))} autoComplete="cc-exp" placeholder="MM/YY" style={{ ...input, fontFamily: MONO }} /></label>
                    <label style={lbl}>CVC<input value={g.ccvc} onChange={e => setG('ccvc', e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" autoComplete="cc-csc" placeholder="123" style={{ ...input, fontFamily: MONO }} /></label>
                  </div>
                  <span style={{ fontSize: 12, color: C.muted }}>ชำระผ่านระบบที่ปลอดภัย ร้านไม่เก็บข้อมูลบัตรของคุณ</span>
                </div>
              )}
              <span style={{ fontSize: 12, color: C.muted, lineHeight: 1.6 }}>ยกเลิกก่อน 24 ชั่วโมงได้รับเงินมัดจำคืนเต็มจำนวน ยกเลิกหลังจากนั้นหรือไม่มาตามนัด ร้านขอสงวนสิทธิ์ไม่คืนมัดจำ</span>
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
                <button style={{ minHeight: 48, border: `1px solid ${C.line2}`, borderRadius: 12, background: '#FFFFFF', fontSize: 14, cursor: 'pointer' }}>เพิ่มในปฏิทิน</button>
                <button style={{ minHeight: 48, border: `1px solid ${C.line2}`, borderRadius: 12, background: '#FFFFFF', fontSize: 14, cursor: 'pointer' }}>เส้นทาง</button>
              </div>
              <div style={{ fontSize: 12, color: C.muted, lineHeight: 1.6, background: C.bg, borderRadius: 12, padding: 14 }}>
                Eat Sight Story · ซอยท่าเตียน ถนนมหาราช เขตพระนคร กรุงเทพฯ 10200<br />ต้องการเปลี่ยนแปลงการจอง กรุณาติดต่อร้านทาง LINE หรือโทรศัพท์
              </div>
            </>
          )}
        </div>

        <div style={{ flex: 'none', borderTop: `1px solid ${C.line}`, padding: '12px 20px 22px', display: 'grid', gap: 8, background: '#FFFFFF' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 12, color: C.muted }}>
            <span>{g.step === 3 ? 'มัดจำ · หักจากค่าอาหาร' : g.step === 4 ? '' : `${g.pax} ท่าน · ${fmtD(g.date)}${g.time != null ? ' · ' + hm(g.time) : ''}`}</span>
            <span style={{ fontFamily: MONO, fontSize: 14, fontWeight: 600, color: C.ink }}>{g.step === 3 ? fmtB(depTotal) : ''}</span>
          </div>
          <button onClick={() => btn.on && btn.act()} style={{ border: 0, borderRadius: 14, minHeight: 52, fontSize: 15, fontWeight: 600, cursor: 'pointer', background: btn.on ? (g.step === 4 ? C.ink : C.accent) : C.disabled, color: '#FFFFFF' }}>{btn.label}</button>
        </div>
      </div>

      {/* explainer + step jumper */}
      <div style={{ maxWidth: 300, display: 'grid', gap: 18, paddingTop: 30 }}>
        <div style={{ display: 'grid', gap: 8 }}>
          <span style={{ fontWeight: 600, fontSize: 22 }}>หน้าจองสำหรับลูกค้า</span>
          <span style={{ fontSize: 14, color: C.muted, lineHeight: 1.6 }}>ลิงก์จากเว็บไซต์และโปรไฟล์ LINE / WhatsApp เวลาที่มีขีดฆ่าคือช่วงที่ลูกค้าในร้านจะเกิน 80 คน</span>
        </div>
        <div style={{ display: 'grid', gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 500, color: C.muted }}>ไปยังหน้าจอ</span>
          {JUMPS.filter(([i]) => dep > 0 || i !== 3).map(([i, l], n) => {
            const a = g.step === i;
            return (
              <button key={i}
                onClick={() => store.setState(x => { const base = x.g.first ? x.g : demoG(); return { g: { ...base, step: i, paying: false, no: i === 4 ? (x.g.no || store.nextNo(base.date)) : x.g.no } }; })}
                style={{ display: 'flex', alignItems: 'center', gap: 10, border: `1px solid ${C.line2}`, borderRadius: 10, padding: '10px 12px', background: a ? C.ink : '#FFFFFF', color: a ? '#FFFFFF' : C.ink, fontSize: 13, cursor: 'pointer', textAlign: 'left' }}>
                <span style={{ fontFamily: MONO, fontSize: 12, opacity: 0.7 }}>{n + 1}</span>{l}
              </button>
            );
          })}
        </div>
        {dep > 0 && (
          <div style={{ display: 'grid', gap: 6, background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, padding: 14, fontSize: 13, lineHeight: 1.6 }}>
            <span style={{ fontWeight: 600 }}>มัดจำ {fmtB(dep)} ต่อท่าน</span>
            <span style={{ color: C.muted }}>คืนเงินเมื่อยกเลิกก่อน 24 ชม. · ปรับจำนวนเงิน (หรือตั้งเป็น 0 เพื่อปิดมัดจำ) ได้ใน <code>src/config.ts</code></span>
          </div>
        )}
        <span style={{ fontSize: 13, color: C.muted, lineHeight: 1.6 }}>ทุกการจองจะได้เลขที่ ES- และเข้ารายการของวันนั้นพร้อมป้าย <b style={{ color: '#9A3A15' }}>ออนไลน์</b> และยอดมัดจำ</span>
      </div>
    </div>
  );
}
