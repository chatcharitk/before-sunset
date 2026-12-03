import { useEffect, useState } from 'react';
import type { Booking } from '../types';
import { store, useApp } from '../store';
import { C, MONO } from '../lib/constants';
import { STATUS } from '../lib/status';
import { addD, clock, fmtB, fmtDLong, hm } from '../lib/time';
import { ZONE_NAME, tableZone } from '../../shared/rules';
import { EventInfo, SlipButton } from './Slip';

/** Days from today, as a short Thai label. */
function inDays(d: string) {
  let n = 0;
  while (addD(clock.today, n) < d && n < 400) n++;
  return n === 0 ? 'วันนี้' : n === 1 ? 'พรุ่งนี้' : `อีก ${n} วัน`;
}

function PayRow({ b }: { b: Booking }) {
  useApp();
  const due = b.minSpend ?? store.suggestedMinSpend(b);
  const [amt, setAmt] = useState(due ?? 0);
  const e = store.eff(b);
  const t = store.tablesFor(b.date).find(x => x.id === e[0]);
  const open = () => { store.go('timeline'); store.openDate(b.date); store.setState({ selB: b.id }); };
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '64px minmax(0,1.4fr) minmax(0,1.2fr) auto', gap: 14, alignItems: 'center', background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, padding: '12px 14px' }}>
      <span style={{ fontFamily: MONO, fontSize: 15, fontWeight: 600 }}>{hm(b.start)}</span>
      <div style={{ display: 'grid', gap: 3, minWidth: 0 }}>
        <span style={{ fontSize: 14, fontWeight: 600 }}>{b.name} · {b.pax} คน</span>
        <span style={{ fontSize: 12, color: C.muted }}>{e.length ? `${store.tnames(b.date, e, ' + ')}${t ? ' · ' + ZONE_NAME[tableZone(t)] : ''}` : 'ยังไม่มีโต๊ะ'} · <span style={{ fontFamily: MONO }}>{b.no}</span></span>
        <EventInfo b={b} />
      </div>
      <div style={{ display: 'grid', gap: 3, fontSize: 12, color: C.muted, minWidth: 0 }}>
        <span style={{ fontFamily: MONO, color: C.ink }}>{b.phone}</span>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{[b.contactVia, b.email].filter(Boolean).join(' · ') || '—'}</span>
      </div>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        <SlipButton b={b} />
        <input type="number" min={0} step={100} value={amt || ''} onChange={ev => setAmt(Math.max(0, Math.round(+ev.target.value || 0)))} placeholder="บาท" aria-label="ยอดที่รับ"
          style={{ width: 92, border: `1px solid ${C.line2}`, borderRadius: 8, padding: '8px', fontFamily: MONO, fontSize: 13 }} />
        <button onClick={() => amt > 0 && store.recordPayment(b, amt)} disabled={amt <= 0}
          style={{ border: 0, borderRadius: 8, padding: '9px 12px', fontSize: 12, fontWeight: 600, cursor: amt > 0 ? 'pointer' : 'not-allowed', background: amt > 0 ? STATUS.seated.fill : C.disabled, color: '#FFFFFF', whiteSpace: 'nowrap' }}>รับชำระแล้ว · ยืนยัน</button>
        <button onClick={open} style={{ border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 8, padding: '8px 10px', fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' }}>เปิด</button>
        <button onClick={() => window.confirm(`ยกเลิกการจอง ${b.no} (${b.name})?`) && store.setStatus(b, 'cancelled')} style={{ border: 0, background: 'transparent', color: C.danger, fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' }}>ยกเลิก</button>
      </div>
    </div>
  );
}

/** Planning: every upcoming booking still awaiting its Minimum Spending payment, grouped by date. */
export default function Payments() {
  useApp();
  const [loading, setLoading] = useState(true);
  useEffect(() => { store.loadPending().catch(() => {}).finally(() => setLoading(false)); }, []);
  const list = store.pendingList();
  const dates = [...new Set(list.map(b => b.date))];
  const total = list.reduce((a, b) => a + (b.minSpend ?? store.suggestedMinSpend(b) ?? 0), 0);
  const soon = addD(clock.today, 3);

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: '28px 24px' }}>
      <div style={{ maxWidth: 1080, margin: '0 auto', display: 'grid', gap: 18 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 16, flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 600, fontSize: 26 }}>รอชำระ</span>
          <span style={{ fontSize: 14, color: C.muted }}>{list.length} การจอง · ยอดรอรับรวม {fmtB(total)}{list.some(b => b.slipAt) ? ` · ส่งสลิปแล้ว ${list.filter(b => b.slipAt).length} รายการ` : ''}</span>
        </div>
        <span style={{ fontSize: 13, color: C.muted, lineHeight: 1.6, marginTop: -8 }}>การจองที่สำรองโต๊ะไว้แต่ยังไม่ได้รับยอดใช้จ่ายขั้นต่ำหรือค่าเซ็ตเมนูงานพิเศษ (★) ตรวจสลิปแล้วกด "รับชำระแล้ว · ยืนยัน" ระบบจะยืนยันการจองและส่งอีเมลแจ้งลูกค้า · การจองงานพิเศษที่ไม่ชำระและไม่ส่งสลิปภายในเวลา ระบบยกเลิกให้อัตโนมัติ</span>
        {!loading && list.length === 0 && <div style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, padding: 24, fontSize: 14, color: C.muted, textAlign: 'center' }}>ไม่มีการจองที่รอชำระ</div>}
        {dates.map(d => {
          const rows = list.filter(b => b.date === d);
          return (
            <section key={d} style={{ display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                <span style={{ fontSize: 15, fontWeight: 600 }}>{fmtDLong(d)}</span>
                <span style={{ fontSize: 12, fontWeight: 600, color: d <= soon ? '#8A6212' : C.muted, background: d <= soon ? '#F6EAD0' : 'transparent', borderRadius: 4, padding: '1px 6px' }}>{inDays(d)}</span>
                <span style={{ fontSize: 12, color: C.muted }}>{rows.length} การจอง</span>
              </div>
              {rows.map(b => <PayRow key={b.id} b={b} />)}
            </section>
          );
        })}
      </div>
    </div>
  );
}
