import type { AppState, Channel } from '../types';
import { store, useApp } from '../store';
import { C, CH, MONO, seg } from '../lib/constants';
import { live } from '../lib/seed';
import { TODAY, addD, beYear, fmtDM, fmtDur } from '../lib/time';

const RANGES: [AppState['histRange'], string][] = [['past', 'ที่ผ่านมา'], ['upcoming', 'ที่จะมาถึง'], ['all', 'ทั้งหมด']];
const STATUSES: [AppState['histStatus'], string][] = [['all', 'ทุกสถานะ'], ['done', 'เสร็จแล้ว'], ['noshow', 'ไม่มาตามนัด'], ['cancelled', 'ยกเลิก'], ['active', 'ยืนยัน / นั่งแล้ว']];
const COLS = '130px 100px 96px minmax(140px,1fr) 44px 70px 92px 96px 110px';
const LIMIT = 150;

export default function History() {
  const s = useApp();
  const q = s.histQ.trim().toLowerCase();
  let hist = s.bookings.filter(b => s.histRange === 'all' || (s.histRange === 'past' ? b.date < TODAY : b.date >= TODAY));
  if (s.histStatus !== 'all') hist = hist.filter(b => (s.histStatus === 'active' ? b.status === 'confirmed' || b.status === 'seated' : b.status === s.histStatus));
  if (q) hist = hist.filter(b => (b.name + ' ' + b.phone + ' ' + b.no).toLowerCase().includes(q));
  hist.sort((a, b) => (s.histRange === 'upcoming' ? a.date.localeCompare(b.date) || a.start - b.start : b.date.localeCompare(a.date) || b.start - a.start));

  const hDone = hist.filter(b => b.status === 'done'), hNo = hist.filter(b => b.status === 'noshow').length;
  const chTop: Partial<Record<Channel, number>> = {};
  hist.forEach(b => { chTop[b.channel] = (chTop[b.channel] || 0) + 1; });
  const topCh = (Object.keys(chTop) as Channel[]).sort((a, b) => chTop[b]! - chTop[a]!)[0];
  const stats = [
    { k: 'การจอง', v: String(hist.length) },
    { k: 'ลูกค้า', v: `${hist.filter(live).reduce((a, b) => a + b.pax, 0)} คน` },
    { k: 'อัตราไม่มาตามนัด', v: hDone.length + hNo ? Math.round(hNo / (hDone.length + hNo) * 100) + '%' : '—' },
    { k: 'เวลาเฉลี่ยต่อโต๊ะ', v: hDone.length ? fmtDur(Math.round(hDone.reduce((a, b) => a + b.dur, 0) / hDone.length / 15) * 15) : '—' },
    { k: 'ช่องทางหลัก', v: topCh ? CH[topCh].l : '—' },
  ];
  const from = addD(TODAY, -14), to = addD(TODAY, 14);

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: 24 }}>
      <div style={{ maxWidth: 1200, margin: '0 auto', display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 600, fontSize: 26 }}>ประวัติการจอง</span>
          <span style={{ fontSize: 13, color: C.muted }}>ทั้งหมด · {fmtDM(from)} – {fmtDM(to)} {beYear(to)}</span>
          <button onClick={() => store.resetDemo()} style={{ marginLeft: 'auto', border: 0, background: 'transparent', fontSize: 12, color: C.muted, cursor: 'pointer', textDecoration: 'underline' }}>รีเซ็ตข้อมูลตัวอย่าง</button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 2, background: C.seg, padding: 3, borderRadius: 8 }}>
            {RANGES.map(([k, l]) => (
              <button key={k} onClick={() => store.setState({ histRange: k })} style={{ border: 0, borderRadius: 6, padding: '7px 12px', fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', cursor: 'pointer', ...seg(s.histRange === k) }}>{l}</button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {STATUSES.map(([k, l]) => (
              <button key={k} onClick={() => store.setState({ histStatus: k })}
                style={{ border: `1px solid ${s.histStatus === k ? C.ink : C.line2}`, borderRadius: 20, padding: '6px 12px', fontSize: 12, cursor: 'pointer', background: s.histStatus === k ? C.seg : '#FFFFFF', color: C.ink, whiteSpace: 'nowrap' }}>{l}</button>
            ))}
          </div>
          <input value={s.histQ} onChange={e => store.setState({ histQ: e.target.value })} placeholder="ค้นหาชื่อ เบอร์โทร หรือเลขที่จอง"
            style={{ marginLeft: 'auto', width: 260, maxWidth: '100%', border: `1px solid ${C.line2}`, borderRadius: 8, padding: '9px 12px', fontSize: 13, background: '#FFFFFF' }} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 10 }}>
          {stats.map(st => (
            <div key={st.k} style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, padding: '14px 16px', display: 'grid', gap: 4 }}>
              <span style={{ fontSize: 12, color: C.muted }}>{st.k}</span><span style={{ fontWeight: 600, fontSize: 24 }}>{st.v}</span>
            </div>
          ))}
        </div>
        <div style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 14, overflowX: 'auto' }}>
          <div style={{ minWidth: 960 }}>
            <div style={{ display: 'grid', gridTemplateColumns: COLS, gap: 10, padding: '10px 16px', borderBottom: `1px solid ${C.line}`, fontSize: 12, color: C.muted, fontWeight: 500 }}>
              <span>เลขที่จอง</span><span>วันที่</span><span>เวลา</span><span>ลูกค้า</span><span>คน</span><span>ระยะเวลา</span><span>ช่องทาง</span><span>โต๊ะ</span><span>สถานะ</span>
            </div>
            {hist.slice(0, LIMIT).map(b => {
              const h = store.dec(b);
              return (
                <div key={b.id} className="hist-row" onClick={() => store.setState({ screen: 'timeline', date: b.date, selB: b.id, filter: 'all', time: b.start })}
                  style={{ display: 'grid', gridTemplateColumns: COLS, gap: 10, padding: '9px 16px', borderBottom: `1px solid ${C.grid}`, fontSize: 13, alignItems: 'center', cursor: 'pointer' }}>
                  <span style={{ fontFamily: MONO, fontSize: 12 }}>{b.no}</span>
                  <span style={{ whiteSpace: 'nowrap' }}>{h.dateText}</span>
                  <span style={{ fontFamily: MONO, fontSize: 12 }}>{h.timeText}</span>
                  <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.name}</span>
                  <span style={{ fontFamily: MONO }}>{b.pax}</span>
                  <span style={{ fontSize: 12 }}>{h.durText}</span>
                  <span><span style={{ padding: '2px 7px', borderRadius: 4, fontSize: 12, fontWeight: 500, background: h.chBg, color: h.chColor }}>{h.chLabel}</span></span>
                  <span style={{ fontFamily: MONO, fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{h.tablesShort}</span>
                  <span style={{ color: h.stColor, fontWeight: 500, fontSize: 12 }}>{h.statusText}</span>
                </div>
              );
            })}
            <div style={{ padding: '12px 16px', fontSize: 12, color: C.muted }}>
              {hist.length > LIMIT ? `แสดง ${LIMIT} จาก ${hist.length} รายการ — ค้นหาเพื่อกรองเพิ่ม` : `${hist.length} รายการ`}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
