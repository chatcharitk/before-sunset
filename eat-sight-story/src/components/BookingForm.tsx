import type { Booking, Channel, FormState } from '../types';
import { store, useApp } from '../store';
import { C, CAP, CH, MONO } from '../lib/constants';
import { blankForm } from '../lib/seed';
import { DOW, SLOTS, TODAY, addD, d2o, durDefault, fmtD, fmtDur, hm } from '../lib/time';

const label = { display: 'grid', gap: 6, fontSize: 13, fontWeight: 500, color: C.muted } as const;
const field = { border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 8, padding: '11px 12px', fontSize: 14, color: C.ink, fontWeight: 400 } as const;
const caption = { fontSize: 13, fontWeight: 500, color: C.muted } as const;
const stepBtn = { width: 38, height: 38, borderRadius: 8, border: `1px solid ${C.line2}`, background: '#FFFFFF', cursor: 'pointer', fontSize: 18 } as const;
const pick = (a: boolean) => ({ border: `1px solid ${a ? C.ink : C.line2}`, background: a ? C.ink : '#FFFFFF', color: a ? '#FFFFFF' : C.ink });

/** Staff entry for phone / LINE / WhatsApp / email / walk-in bookings. */
export default function BookingForm() {
  const s = useApp();
  const f = s.form;
  const setF = <K extends keyof FormState>(k: K, v: FormState[K]) => store.setState(x => ({ form: { ...x.form, [k]: v } }));
  const fDur = f.dur || durDefault(f.pax);
  const fAfter = store.peak(f.date, f.time, f.time + fDur) + f.pax, fOk = fAfter <= CAP, fReady = fOk && f.name.trim().length > 0;
  const days = Array.from({ length: 14 }, (_, i) => addD(TODAY, i));
  const no = store.nextNo(f.date);
  const ch = CH[f.channel];

  const submit = () => {
    if (!fOk) { store.say('การจองนี้จะเกินเพดาน 80 คน'); return; }
    if (!f.name.trim()) { store.say('กรุณาใส่ชื่อลูกค้า'); return; }
    const nb: Booking = { id: no, no, date: f.date, name: f.name.trim(), pax: f.pax, start: f.time, dur: fDur, channel: f.channel, phone: f.phone || '—', note: f.note, tables: [], status: 'confirmed', deposit: null };
    store.setState(x => ({ bookings: [...x.bookings, nb], screen: 'timeline', date: f.date, selB: no, filter: 'open', form: blankForm() }));
    store.say(`${no} · เพิ่ม ${nb.name} ใน ${fmtD(f.date)} แล้ว`);
  };

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: '28px 24px' }}>
      <div style={{ maxWidth: 1000, margin: '0 auto', display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 300px', gap: 28, alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 22, background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 18, padding: 30 }}>
          <div style={{ display: 'grid', gap: 4 }}>
            <span style={{ fontWeight: 600, fontSize: 26, lineHeight: 1.2 }}>บันทึกการจอง</span>
            <span style={{ fontSize: 13, color: C.muted, lineHeight: 1.6 }}>สำหรับการจองทางโทรศัพท์ LINE WhatsApp อีเมล หรือวอล์กอิน ระบบจะออกเลขที่จองและส่งเข้ารายการของวันนั้น</span>
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            <span style={caption}>รับจองทาง</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {(Object.keys(CH) as Channel[]).filter(k => k !== 'Online').map(k => {
                const a = f.channel === k;
                return (
                  <button key={k} onClick={() => setF('channel', k)}
                    style={{ border: `1.5px solid ${a ? CH[k].c : C.line2}`, borderRadius: 20, padding: '7px 14px', fontSize: 13, fontWeight: 500, cursor: 'pointer', background: a ? CH[k].bg : '#FFFFFF', color: CH[k].c }}>{CH[k].l}</button>
                );
              })}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            <label style={label}>ชื่อลูกค้า<input value={f.name} onChange={e => setF('name', e.target.value)} placeholder="คุณ…" style={field} /></label>
            <label style={label}>เบอร์โทร / LINE ID<input value={f.phone} onChange={e => setF('phone', e.target.value)} placeholder="08x xxx xxxx" style={{ ...field, fontFamily: MONO }} /></label>
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            <span style={caption}>วันที่</span>
            <div style={{ display: 'flex', gap: 4, overflowX: 'auto', paddingBottom: 2 }}>
              {days.map(d => {
                const od = d2o(d);
                return (
                  <button key={d} onClick={() => setF('date', d)}
                    style={{ flex: 'none', width: 54, height: 50, borderRadius: 10, ...pick(f.date === d), cursor: 'pointer', display: 'grid', justifyItems: 'center', alignContent: 'center', gap: 2, padding: 0 }}>
                    <span style={{ fontSize: 11, opacity: 0.75 }}>{d === TODAY ? 'วันนี้' : DOW[od.getUTCDay()]}</span>
                    <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1 }}>{od.getUTCDate()}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            <span style={caption}>จำนวนลูกค้า</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button onClick={() => setF('pax', Math.max(1, f.pax - 1))} style={stepBtn}>−</button>
              <span style={{ fontWeight: 600, fontSize: 26, minWidth: 34, textAlign: 'center', lineHeight: 1 }}>{f.pax}</span>
              <button onClick={() => setF('pax', Math.min(40, f.pax + 1))} style={stepBtn}>+</button>
            </div>
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            <span style={caption}>เวลามาถึง</span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(66px,1fr))', gap: 6 }}>
              {SLOTS.map(t => {
                const ok = store.peak(f.date, t, t + fDur) + f.pax <= CAP;
                return (
                  <button key={t} onClick={() => setF('time', t)}
                    style={{ borderRadius: 8, padding: '8px 0', fontFamily: MONO, fontSize: 12.5, cursor: 'pointer', ...pick(f.time === t), opacity: ok ? 1 : 0.35 }}>{hm(t)}</button>
                );
              })}
            </div>
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            <span style={caption}>ระยะเวลาโดยประมาณ · ตั้งอัตโนมัติตามจำนวนคน ปรับได้</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {[60, 90, 120, 150, 180, 240].map(m => {
                const a = fDur === m;
                return (
                  <button key={m} onClick={() => setF('dur', m)} style={{ borderRadius: 20, padding: '7px 14px', fontSize: 13, cursor: 'pointer', ...pick(a) }}>
                    {fmtDur(m) + (!f.dur && a ? ' · อัตโนมัติ' : '')}
                  </button>
                );
              })}
            </div>
          </div>
          <label style={label}>หมายเหตุ
            <textarea value={f.note} onChange={e => setF('note', e.target.value)} rows={2} placeholder="เค้กวันเกิด แพ้อาหาร ขอโต๊ะริมน้ำ…" style={{ ...field, resize: 'vertical' }} />
          </label>
        </div>

        <div style={{ display: 'grid', gap: 14, position: 'sticky', top: 0 }}>
          <div style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 18, padding: 20, display: 'grid', gap: 10 }}>
            <span style={caption}>ช่วงที่แน่นที่สุด {`${hm(f.time)}–${hm(f.time + fDur)} · ${fmtD(f.date)}`}</span>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
              <span style={{ fontWeight: 600, fontSize: 34, lineHeight: 1 }}>{fAfter}</span>
              <span style={{ fontSize: 12, color: C.muted }}>/ 80 รวมกลุ่มนี้</span>
            </div>
            <div style={{ height: 6, background: C.seg, borderRadius: 3, overflow: 'hidden' }}><div style={{ height: '100%', width: Math.min(100, fAfter / CAP * 100) + '%', background: fOk ? C.accent : C.danger }} /></div>
            <span style={{ fontSize: 12, color: fOk ? C.teal : C.danger, fontWeight: 500 }}>
              {fOk ? `รับได้ — เหลือ ${CAP - fAfter} ที่ในช่วงที่แน่นที่สุด` : `เกินเพดาน 80 คนอยู่ ${fAfter - CAP} คน — แนะนำเวลาอื่น`}
            </span>
          </div>
          <div style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, padding: '12px 14px', display: 'grid', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontFamily: MONO, fontSize: 12.5, fontWeight: 500 }}>{`${hm(f.time)}–${hm(f.time + fDur)}`}</span>
              <span style={{ flex: 1 }} />
              <span style={{ fontSize: 12, background: C.ink, color: '#FFFFFF', borderRadius: 20, padding: '2px 8px' }}>{f.pax} คน</span>
            </div>
            <span style={{ fontSize: 14, fontWeight: 500 }}>{f.name || 'ชื่อลูกค้า'}</span>
            <div style={{ display: 'flex', gap: 8, fontSize: 12 }}>
              <span style={{ padding: '2px 7px', borderRadius: 4, fontWeight: 500, background: ch.bg, color: ch.c }}>{ch.l}</span>
              <span style={{ color: C.danger, fontWeight: 500 }}>รอจัดโต๊ะ</span>
            </div>
            <span style={{ fontFamily: MONO, fontSize: 11, color: C.faint }}>{no}</span>
          </div>
          <button onClick={submit} style={{ border: 0, borderRadius: 10, padding: 14, fontSize: 14, fontWeight: 600, cursor: 'pointer', background: fReady ? C.accent : C.disabled, color: '#FFFFFF' }}>เพิ่มการจอง</button>
        </div>
      </div>
    </div>
  );
}
