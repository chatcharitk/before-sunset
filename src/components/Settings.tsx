import { useState } from 'react';
import type { MailEvent, Settings as S, Zone } from '../types';
import { store, useApp } from '../store';
import { C, MONO } from '../lib/constants';
import { DEFAULT_SETTINGS, ZONES, ZONE_NAME } from '../../shared/rules';

const card = { display: 'grid', gap: 12, background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, padding: 22 } as const;
const num = { width: 90, border: `1px solid ${C.line2}`, borderRadius: 8, padding: '7px 8px', fontFamily: MONO, fontSize: 13 } as const;
const EVENTS: [MailEvent, string][] = [['created', 'จองใหม่'], ['confirmed', 'ยืนยัน / รับชำระ'], ['changed', 'แก้ไขวันเวลา'], ['cancelled', 'ยกเลิก'], ['other', 'อื่น ๆ (No-show)']];

/** Back office: Minimum Spending prices, festival dates and email notifications. */
export default function Settings() {
  const app = useApp();
  const [s, setS] = useState<S>(() => structuredClone(app.settings ?? DEFAULT_SETTINGS));
  const [day, setDay] = useState('');
  const tier = (z: Zone, i: number, k: 'upTo' | 'weekday' | 'holiday', v: number) =>
    setS(x => ({ ...x, pricing: { ...x.pricing, [z]: x.pricing[z].map((t, j) => (j === i ? { ...t, [k]: v } : t)) } }));
  const email = (p: Partial<S['email']>) => setS(x => ({ ...x, email: { ...x.email, ...p } }));
  const check = (on: boolean, set: () => void, label: string) => (
    <label key={label} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, cursor: 'pointer' }}><input type="checkbox" checked={on} onChange={set} />{label}</label>
  );

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: '28px 24px' }}>
      <div style={{ maxWidth: 820, margin: '0 auto', display: 'grid', gap: 18 }}>
        <span style={{ fontWeight: 600, fontSize: 26 }}>ตั้งค่า</span>
        <div style={card}>
          <span style={{ fontWeight: 600 }}>ยอดใช้จ่ายขั้นต่ำ (Minimum Spending) · บาท</span>
          {ZONES.map(z => (
            <div key={z} style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>{ZONE_NAME[z]}</span>
              <div style={{ display: 'grid', gridTemplateColumns: '110px 110px 110px 40px', gap: 6, fontSize: 12, color: C.muted }}><span>ไม่เกิน (คน)</span><span>วันธรรมดา</span><span>วันหยุด/เทศกาล</span><span /></div>
              {s.pricing[z].map((t, i) => (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: '110px 110px 110px 40px', gap: 6 }}>
                  <input type="number" min={1} value={t.upTo} onChange={e => tier(z, i, 'upTo', +e.target.value)} style={num} />
                  <input type="number" min={0} step={100} value={t.weekday} onChange={e => tier(z, i, 'weekday', +e.target.value)} style={num} />
                  <input type="number" min={0} step={100} value={t.holiday} onChange={e => tier(z, i, 'holiday', +e.target.value)} style={num} />
                  <button onClick={() => setS(x => ({ ...x, pricing: { ...x.pricing, [z]: x.pricing[z].filter((_, j) => j !== i) } }))} style={{ border: 0, background: 'transparent', cursor: 'pointer', color: C.muted }}>✕</button>
                </div>
              ))}
              <button onClick={() => setS(x => { const l = x.pricing[z].at(-1); return { ...x, pricing: { ...x.pricing, [z]: [...x.pricing[z], { upTo: (l?.upTo ?? 0) + 2, weekday: l?.weekday ?? 0, holiday: l?.holiday ?? 0 }] } }; })}
                style={{ justifySelf: 'start', border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 8, padding: '6px 10px', fontSize: 12, cursor: 'pointer' }}>+ เพิ่มขั้น</button>
            </div>
          ))}
          <span style={{ fontSize: 11, color: C.faint }}>จำนวนคนสูงสุดของขั้นสุดท้าย = จำนวนที่รับจองออนไลน์ได้สูงสุดในโซนนั้น · ยอด 0 = ไม่มียอดขั้นต่ำ (ยืนยันการจองทันที)</span>
        </div>

        <div style={card}>
          <span style={{ fontWeight: 600 }}>วันหยุด / เทศกาล (ใช้ราคาวันหยุด)</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <input type="date" value={day} onChange={e => setDay(e.target.value)} style={{ ...num, width: 170 }} />
            <button onClick={() => { if (day && !s.holidays.includes(day)) setS(x => ({ ...x, holidays: [...x.holidays, day].sort() })); setDay(''); }} style={{ border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 8, padding: '6px 12px', fontSize: 12, cursor: 'pointer' }}>เพิ่ม</button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {s.holidays.length === 0 && <span style={{ fontSize: 12, color: C.faint }}>ยังไม่มี</span>}
            {s.holidays.map(d => (
              <button key={d} onClick={() => setS(x => ({ ...x, holidays: x.holidays.filter(y => y !== d) }))} style={{ border: `1px solid ${C.line2}`, background: C.bg, borderRadius: 16, padding: '4px 10px', fontSize: 12, fontFamily: MONO, cursor: 'pointer' }}>{d} ✕</button>
            ))}
          </div>
        </div>

        <div style={card}>
          <span style={{ fontWeight: 600 }}>แจ้งเตือนทางอีเมล</span>
          {check(s.email.enabled, () => email({ enabled: !s.email.enabled }), 'เปิดการส่งอีเมล')}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
            {EVENTS.map(([k, l]) => check(s.email.events[k], () => email({ events: { ...s.email.events, [k]: !s.email.events[k] } }), l))}
          </div>
          <div style={{ display: 'flex', gap: 16 }}>
            {check(s.email.toAdmin, () => email({ toAdmin: !s.email.toAdmin }), 'ส่งถึง Admin')}
            {check(s.email.toGuest, () => email({ toGuest: !s.email.toGuest }), 'ส่งถึงลูกค้า')}
          </div>
          <label style={{ display: 'grid', gap: 6, fontSize: 13, color: C.muted }}>อีเมล Admin (คั่นด้วยจุลภาค)
            <input value={s.email.admins.join(', ')} onChange={e => email({ admins: e.target.value.split(',').map(x => x.trim()).filter(Boolean) })} style={{ ...num, width: '100%', fontFamily: 'inherit' }} />
          </label>
        </div>

        <button onClick={() => void store.saveSettings(s)} disabled={app.busy}
          style={{ justifySelf: 'end', border: 0, borderRadius: 10, padding: '12px 28px', fontSize: 14, fontWeight: 600, cursor: 'pointer', background: C.accent, color: '#FFFFFF' }}>{app.busy ? 'กำลังบันทึก…' : 'บันทึกการตั้งค่า'}</button>
      </div>
    </div>
  );
}
