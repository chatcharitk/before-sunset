import { useEffect, useState } from 'react';
import { C } from '../lib/constants';
import { addD, clock, d2o } from '../lib/time';

const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const WEEK = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

const monthStart = (d: string) => d.slice(0, 8) + '01';
const shiftMonth = (first: string, n: number) => {
  const o = d2o(first);
  return new Date(Date.UTC(o.getUTCFullYear(), o.getUTCMonth() + n, 1)).toISOString().slice(0, 10);
};
const monthEnd = (first: string) => addD(shiftMonth(first, 1), -1);

export interface DayLoad { guests: number; cap: number }
/** Wording for the calendar (Thai when not given): month title, weekday heads, shortcut and arrow labels. */
export interface CalLabels { title: (year: number, month: number) => string; week: string[]; today: string; tomorrow: string; week1: string; prev: string; next: string }
const TH_LABELS: CalLabels = { title: (y, m) => `${MONTHS[m]} ${y + 543}`, week: WEEK, today: 'วันนี้', tomorrow: 'พรุ่งนี้', week1: '+1 สัปดาห์', prev: 'เดือนก่อน', next: 'เดือนถัดไป' };

interface Props {
  value: string;
  onChange: (d: string) => void;
  min: string;
  max: string;
  /** Booking load to show under each day (staff view). */
  load?: (d: string) => DayLoad | null;
  /** Called with the visible month's first/last day (to fetch its bookings). */
  onMonth?: (from: string, to: string) => void;
  /** Bigger touch targets for the guest page. */
  large?: boolean;
  labels?: CalLabels;
  /** Days inside min–max that still can't be picked (guest page: days not open for online booking). */
  off?: (d: string) => boolean;
}

/** Month grid date picker with month navigation and quick shortcuts. */
export default function MonthCalendar({ value, onChange, min, max, load, onMonth, large, labels = TH_LABELS, off }: Props) {
  const [month, setMonth] = useState(monthStart(value));
  useEffect(() => { setMonth(monthStart(value)); }, [value]);
  useEffect(() => { onMonth?.(month, monthEnd(month)); }, [month]); // eslint-disable-line react-hooks/exhaustive-deps

  const o = d2o(month);
  const lead = o.getUTCDay();
  const days = Array.from({ length: d2o(monthEnd(month)).getUTCDate() }, (_, i) => addD(month, i));
  const cells: (string | null)[] = [...Array(lead).fill(null), ...days];
  while (cells.length % 7) cells.push(null);
  const canPrev = month > monthStart(min), canNext = shiftMonth(month, 1) <= max;
  const tomorrow = addD(clock.today, 1);
  const h = large ? 46 : 44;

  const navBtn = (on: boolean) => ({ width: 32, height: 32, borderRadius: 8, border: `1px solid ${C.line2}`, background: '#FFFFFF', cursor: on ? 'pointer' : 'not-allowed', opacity: on ? 1 : 0.35, fontSize: 15, color: C.ink } as const);
  const quick = (label: string, d: string) => {
    const ok = d >= min && d <= max && !off?.(d), a = value === d;
    return (
      <button key={label} type="button" onClick={() => ok && onChange(d)} disabled={!ok}
        style={{ border: `1px solid ${a ? C.ink : C.line2}`, borderRadius: 16, padding: '5px 11px', fontSize: 12, fontWeight: 500, cursor: ok ? 'pointer' : 'not-allowed', background: a ? C.ink : '#FFFFFF', color: a ? '#FFFFFF' : C.ink, opacity: ok ? 1 : 0.4 }}>{label}</button>
    );
  };

  return (
    <div style={{ display: 'grid', gap: 10, maxWidth: large ? undefined : 420 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button type="button" aria-label={labels.prev} onClick={() => canPrev && setMonth(shiftMonth(month, -1))} disabled={!canPrev} style={navBtn(canPrev)}>‹</button>
        <span style={{ flex: 1, textAlign: 'center', fontSize: 15, fontWeight: 600 }}>{labels.title(o.getUTCFullYear(), o.getUTCMonth())}</span>
        <button type="button" aria-label={labels.next} onClick={() => canNext && setMonth(shiftMonth(month, 1))} disabled={!canNext} style={navBtn(canNext)}>›</button>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {quick(labels.today, clock.today)}
        {quick(labels.tomorrow, tomorrow)}
        {quick(labels.week1, addD(clock.today, 7))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0,1fr))', gap: 4 }}>
        {labels.week.map(w => <span key={w} style={{ textAlign: 'center', fontSize: 11, color: C.muted, padding: '2px 0' }}>{w}</span>)}
        {cells.map((d, i) => {
          if (!d) return <span key={'e' + i} />;
          const ok = d >= min && d <= max && !off?.(d), a = d === value, isToday = d === clock.today;
          const l = ok && load ? load(d) : null;
          const pct = l && l.cap ? Math.min(1, l.guests / l.cap) : 0;
          const bar = pct >= 0.9 ? '#B3261E' : pct >= 0.6 ? '#E8B04B' : '#2F7D4A';
          return (
            <button key={d} type="button" onClick={() => ok && onChange(d)} disabled={!ok}
              title={l ? `${l.guests} คน` : undefined}
              style={{ height: h, borderRadius: 10, padding: 0, cursor: ok ? 'pointer' : 'default', border: `1px solid ${a ? C.ink : isToday ? C.accent : ok ? C.line2 : 'transparent'}`, background: a ? C.ink : ok ? '#FFFFFF' : 'transparent', color: a ? '#FFFFFF' : ok ? C.ink : '#C9C5BD', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
              <span style={{ fontSize: 14, fontWeight: a || isToday ? 600 : 500, lineHeight: 1 }}>{d2o(d).getUTCDate()}</span>
              {load && ok && (
                <span style={{ width: '60%', height: 3, borderRadius: 2, background: a ? 'rgba(255,255,255,.25)' : C.seg, overflow: 'hidden' }}>
                  <span style={{ display: 'block', height: '100%', width: `${pct * 100}%`, background: a ? '#FFFFFF' : bar }} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
