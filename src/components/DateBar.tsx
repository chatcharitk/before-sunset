import { useEffect, useRef, useState } from 'react';
import { store, useApp } from '../store';
import { C } from '../lib/constants';
import { STAFF_DAYS, holidayOn, live } from '../../shared/rules';
import { clock, DOW, addD, d2o, fmtD, hm } from '../lib/time';
import MonthCalendar from './MonthCalendar';

const HOL = '#C2861B';
const pill = { border: `1px solid ${C.line2}`, borderRadius: 8, background: '#FFFFFF', padding: '7px 12px', fontSize: 13, cursor: 'pointer' } as const;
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
  // Month calendar to jump straight to any date, and shortcuts to the next festival / event days.
  const [cal, setCal] = useState(false);
  const pop = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!cal) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setCal(false); };
    const click = (e: MouseEvent) => { if (pop.current && !pop.current.contains(e.target as Node)) setCal(false); };
    window.addEventListener('keydown', key);
    window.addEventListener('mousedown', click);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('mousedown', click); };
  }, [cal]);
  const upcoming = (s.settings?.holidays || []).filter(h => h.date >= clock.today).slice(0, 3);
  const short = (d: string) => d2o(d).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', timeZone: 'UTC' });

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '10px 14px', padding: '10px 20px', borderBottom: `1px solid ${C.line}`, background: '#FFFFFF', flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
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
        <button onClick={() => store.openDate(clock.today)} style={{ ...pill, marginLeft: 6 }}>วันนี้</button>
        <div ref={pop} style={{ position: 'relative' }}>
          <button onClick={() => setCal(v => !v)} aria-expanded={cal} style={{ ...pill, ...(cal ? { background: C.ink, color: '#FFFFFF', borderColor: C.ink } : {}) }}>📅 เลือกวัน</button>
          {cal && (
            <div role="dialog" aria-label="เลือกวันที่" style={{ position: 'absolute', top: 'calc(100% + 6px)', left: 0, zIndex: 40, width: 320, background: '#FFFFFF', border: `1px solid ${C.line2}`, borderRadius: 12, boxShadow: '0 12px 32px rgba(16,15,13,.18)', padding: 12 }}>
              <MonthCalendar value={s.date} min={addD(clock.today, -365)} max={addD(clock.today, STAFF_DAYS)} onChange={d => { setCal(false); store.openDate(d); }} />
            </div>
          )}
        </div>
        {upcoming.map(h => (
          <button key={h.date} onClick={() => store.openDate(h.date)} title={h.name || 'วันหยุด / เทศกาล'}
            style={{ ...pill, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#7A4E0E', background: s.date === h.date ? '#F6DDA6' : '#FBEBC8', borderColor: '#EBCB86' }}>
            ★ {short(h.date)}{h.name ? ' · ' + h.name : ''}
          </button>
        ))}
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
