// "My bookings": the signed-in guest's bookings, with change and cancel while the booking is still open to online changes.
import { useEffect, useState, type ReactNode } from 'react';
import { api, type MyBooking } from '../api';
import { C, MONO } from '../lib/constants';
import { VENUE } from '../../shared/venue';
import { GUEST_CHANGE_CUTOFF_MIN } from '../../shared/rules';
import { clock, hm } from '../lib/time';
import { errText, useLang } from './i18n';
import LangSwitch from './LangSwitch';
import PayPanel from './PayPanel';

const btn = { minHeight: 44, borderRadius: 12, fontSize: 13, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none', padding: '0 14px' } as const;
const ST_COLOR: Record<string, [string, string]> = {
  pending: ['#EBE3F4', '#5B3F86'], confirmed: ['#E3EFEA', '#1E5E57'], seated: ['#DCE6F5', '#1F4E8C'],
  done: ['#ECEAE5', '#6B6862'], cancelled: ['#F6DEDB', '#A3352A'], noshow: ['#F6DEDB', '#A3352A'],
};

export default function MyBookings({ tabs, onBack, onChange, onExpired }: { tabs?: ReactNode; onBack: () => void; onChange: (b: MyBooking) => void; onExpired: () => void }) {
  const [lang, t] = useLang();
  const m = t.mine;
  const [list, setList] = useState<MyBooking[] | null>(null);
  const [err, setErr] = useState<{ code?: string; message: string } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  /** Booking whose payment panel (QR, slip) is open. */
  const [paying, setPaying] = useState('');

  const load = () => api.myBookings().then(r => setList(r.bookings)).catch(e => {
    if ((e as { status?: number }).status === 401) onExpired(); else { setErr(e as Error); setList([]); }
  });
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const cancel = async (b: MyBooking) => {
    if (!window.confirm(m.cancelAsk(b.no))) return;
    setBusy(b.no); setErr(null); setNote(null);
    try { await api.cancelMine(b.no); setNote(m.cancelled(b.no)); await load(); }
    catch (e) { if ((e as { status?: number }).status === 401) { onExpired(); return; } setErr(e as Error); await load(); }
    setBusy('');
  };

  const isUpcoming = (b: MyBooking) => (b.status === 'pending' || b.status === 'confirmed' || b.status === 'seated') && (b.date > clock.today || (b.date === clock.today && b.time + b.dur > clock.now));
  const upcoming = (list || []).filter(isUpcoming).sort((a, b) => a.date.localeCompare(b.date) || a.time - b.time);
  const past = (list || []).filter(b => !isUpcoming(b));

  const card = (b: MyBooking) => {
    const [bg, ink] = ST_COLOR[b.status] || ST_COLOR.done;
    const open = isUpcoming(b);
    return (
      <div key={b.no} style={{ display: 'grid', gap: 10, border: `1px solid ${C.line}`, borderRadius: 14, padding: 14, background: '#FFFFFF', opacity: open ? 1 : 0.75 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 15, fontWeight: 600, flex: 1, minWidth: 0 }}>{b.menu && '★ '}{t.fmtD(b.date)} · {hm(b.time)}{b.menu ? `–${hm(b.time + b.dur)}` : ''}</span>
          <span style={{ fontSize: 11, fontWeight: 600, background: bg, color: ink, borderRadius: 999, padding: '3px 9px', whiteSpace: 'nowrap' }}>{b.status === 'pending' && b.slip ? m.stSlip : m.st[b.status] || b.status}</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 12px', fontSize: 13 }}>
          <span style={{ color: C.muted }}>{t.rowPax}</span><span>{t.pax(b.pax)}</span>
          {b.zone && <><span style={{ color: C.muted }}>{t.rowZone}</span><span>{t.zoneName[b.zone]}</span></>}
          <span style={{ color: C.muted }}>{t.rowNo}</span><span style={{ fontFamily: MONO }}>{b.no}</span>
          {b.menu && <><span style={{ color: C.muted }}>{t.ev.rowMenu}</span><span>{b.menu.map(x => `${x.name} ×${x.qty}`).join(', ')}</span></>}
          {b.menu && b.minSpend ? <><span style={{ color: C.muted }}>{t.ev.rowDeposit}</span><span style={{ fontFamily: MONO }}>฿{b.minSpend.toLocaleString('en-US')}{b.paid ? ' ✓' : ''}</span></> : null}
        </div>
        {/* Event booking still awaiting its deposit: pay (PromptPay QR or bank transfer) and send the slip. */}
        {open && b.menu && b.status === 'pending' && !b.paid && (paying === b.no
          ? <PayPanel no={b.no} onExpired={onExpired} onChanged={() => void load()} />
          : <button type="button" onClick={() => setPaying(b.no)} style={{ ...btn, border: 0, background: b.slip ? '#E3EFEA' : '#5B3F86', color: b.slip ? '#1E5E57' : '#FFFFFF' }}>{b.slip ? '✓ ' + t.ev.waitCheck : t.ev.payNow}</button>)}
        {open && (b.canChange || b.canCancel ? (
          <div style={{ display: 'grid', gridTemplateColumns: b.canChange ? '1fr 1fr' : '1fr', gap: 8 }}>
            {b.canChange && <button type="button" onClick={() => onChange(b)} disabled={!!busy} style={{ ...btn, border: 0, background: C.accent, color: '#FFFFFF' }}>{m.change}</button>}
            <button type="button" onClick={() => void cancel(b)} disabled={!!busy} style={{ ...btn, border: `1px solid ${C.line2}`, background: '#FFFFFF', color: C.danger }}>{busy === b.no ? t.sending : m.cancel}</button>
          </div>
        ) : b.status !== 'seated' && (
          <div style={{ display: 'grid', gap: 8, fontSize: 12, color: '#6B4A12', background: '#FBF0DC', borderRadius: 10, padding: '10px 12px', lineHeight: 1.5 }}>
            <span>{b.menu ? t.ev.eventLocked : b.paid ? m.paid : m.locked}</span>
            {VENUE.line && <a href={VENUE.line} target="_blank" rel="noopener noreferrer" style={{ ...btn, minHeight: 40, background: '#06C755', color: '#FFFFFF' }}>{t.contactAdmin}</a>}
          </div>
        ))}
      </div>
    );
  };

  return (
    <>
      <div style={{ flex: 'none', display: 'grid', gap: 10, padding: '12px 20px', borderBottom: `1px solid ${C.grid}` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 32 }}>
          {!tabs && <button onClick={onBack} aria-label={t.back} style={{ width: 32, height: 32, borderRadius: 16, border: `1px solid ${C.line2}`, background: '#FFFFFF', cursor: 'pointer', fontSize: 15, flex: 'none' }}>‹</button>}
          <div style={{ display: 'grid', lineHeight: 1.25, minWidth: 0 }}>
            <span style={{ fontSize: 15, fontWeight: 600 }}>{VENUE.name}</span>
          </div>
          <LangSwitch />
        </div>
        {tabs}
      </div>
      <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: '16px 20px calc(24px + env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* The online change / cancel rule only applies to ordinary bookings (event bookings can't be cancelled). */}
        {upcoming.some(b => !b.menu) && <span style={{ fontSize: 12, color: C.muted, lineHeight: 1.6 }}>{m.rule(GUEST_CHANGE_CUTOFF_MIN / 60)}</span>}
        {note && <div role="status" style={{ background: '#E3EFEA', color: '#1E5E57', borderRadius: 12, padding: '12px 14px', fontSize: 13 }}>{note}</div>}
        {err && <div role="alert" style={{ background: '#F6DEDB', color: C.danger, borderRadius: 12, padding: '12px 14px', fontSize: 13, lineHeight: 1.5 }}>{errText(t, lang, err)}</div>}
        {list == null ? <span style={{ fontSize: 13, color: C.muted }}>{m.loading}</span> : list.length === 0 ? (
          <div style={{ display: 'grid', gap: 12, justifyItems: 'center', padding: '24px 0', color: C.muted, fontSize: 13 }}>
            {m.empty}
            <button type="button" onClick={onBack} style={{ ...btn, border: 0, background: C.accent, color: '#FFFFFF', minWidth: 160 }}>{m.book}</button>
          </div>
        ) : (
          <>
            {upcoming.length > 0 && <span style={{ fontSize: 13, fontWeight: 600 }}>{m.upcoming}</span>}
            {upcoming.map(card)}
            {past.length > 0 && <span style={{ fontSize: 13, fontWeight: 600, marginTop: 6 }}>{m.past}</span>}
            {past.map(card)}
          </>
        )}
      </div>
    </>
  );
}
