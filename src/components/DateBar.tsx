import { store, useApp } from '../store';
import { C } from '../lib/constants';
import { holidayOn, live } from '../../shared/rules';
import { clock, DOW, addD, d2o, fmtD, hm } from '../lib/time';

const HOL = '#C2861B';
const navBtn = { width: 30, height: 52, border: 0, borderRadius: 8, background: C.bg, cursor: 'pointer', fontSize: 16 } as const;

export default function DateBar() {
  const s = useApp();
  const dayLive = s.bookings.filter(b => b.date === s.date && live(b));
  const { pk, pkAt } = store.dayPeak(s.date);
  const cap = store.capFor(s.date).total;
  const isToday = s.date === clock.today, isPast = s.date < clock.today;
  const hol = (d: string) => (s.settings ? holidayOn(s.settings, d) : undefined);
  const today = hol(s.date);
  const dayGuests = (d: string) => s.bookings.filter(b => b.date === d && live(b)).reduce((a, b) => a + b.pax, 0);

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '10px 14px', padding: '10px 20px', borderBottom: `1px solid ${C.line}`, background: '#FFFFFF', flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <button onClick={() => store.openDate(addD(s.date, -1))} style={navBtn}>‹</button>
        {[-3, -2, -1, 0, 1, 2, 3].map(o => {
          const d = addD(s.date, o), sel = o === 0, g = dayGuests(d), od = d2o(d), h = hol(d);
          return (
            <button key={d} onClick={() => store.openDate(d)} title={h ? `วันหยุด / เทศกาล${h.name ? ' · ' + h.name : ''}` : undefined}
              style={{ position: 'relative', width: 56, height: 52, border: `1px solid ${sel ? C.ink : d === clock.today ? C.accent : C.line}`, borderRadius: 10, background: sel ? C.ink : '#FFFFFF', color: sel ? '#FFFFFF' : d < clock.today ? C.faint : C.ink, cursor: 'pointer', display: 'grid', justifyItems: 'center', alignContent: 'center', gap: 3, padding: 0 }}>
              {h && <span aria-hidden="true" style={{ position: 'absolute', top: 3, right: 4, fontSize: 9, lineHeight: 1, color: sel ? '#F2C46B' : HOL }}>★</span>}
              <span style={{ fontSize: 11, opacity: 0.75 }}>{d === clock.today ? 'วันนี้' : DOW[od.getUTCDay()]}</span>
              <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1 }}>{od.getUTCDate()}</span>
              <span style={{ width: 28, height: 3, borderRadius: 2, background: sel ? 'rgba(255,255,255,.25)' : C.seg, overflow: 'hidden', display: 'block' }}>
                <span style={{ display: 'block', height: '100%', width: Math.min(100, g / 180 * 100) + '%', background: sel ? '#FFFFFF' : C.accent }} />
              </span>
            </button>
          );
        })}
        <button onClick={() => store.openDate(addD(s.date, 1))} style={navBtn}>›</button>
        <button onClick={() => store.openDate(clock.today)} style={{ marginLeft: 6, border: `1px solid ${C.line2}`, borderRadius: 8, background: '#FFFFFF', padding: '7px 12px', fontSize: 13, cursor: 'pointer' }}>วันนี้</button>
      </div>
      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'baseline', gap: '8px 14px', flexWrap: 'wrap', fontSize: 13, color: C.muted }}>
        <span style={{ fontWeight: 600, fontSize: 20, color: C.ink, whiteSpace: 'nowrap' }}>{fmtD(s.date) + (isToday ? ' · วันนี้' : '')}</span>
        {today && <span title={today.detail || undefined} style={{ fontSize: 12, fontWeight: 600, color: '#7A4E0E', background: '#FBEBC8', borderRadius: 4, padding: '2px 8px', whiteSpace: 'nowrap', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis' }}>★ {today.name || 'วันหยุด / เทศกาล'}</span>}
        {isPast && <span style={{ fontSize: 12, background: C.seg, borderRadius: 4, padding: '2px 7px', whiteSpace: 'nowrap' }}>วันที่ผ่านมา</span>}
        <span style={{ whiteSpace: 'nowrap' }}>{dayLive.length} การจอง · {dayLive.reduce((a, b) => a + b.pax, 0)} คน</span>
        <span style={{ whiteSpace: 'nowrap', color: pk >= cap * 0.9 ? C.danger : C.accent }}>สูงสุด {pk}/{cap} เวลา {hm(pkAt)}</span>
      </div>
    </div>
  );
}
