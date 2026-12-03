// Event bookings on the staff side: the set menus picked, the deposit deadline and the guest's payment slip.
import { useEffect, useState, type CSSProperties } from 'react';
import type { Booking } from '../types';
import { api } from '../api';
import { C } from '../lib/constants';
import { menuText, venueNow } from '../../shared/rules';

/** "ชำระภายใน 18:42" while the deposit is still due; "เลยเวลา" once it passed. */
export function payByText(b: Booking) {
  if (!b.payBy || b.deposit || b.slipAt || b.status !== 'pending') return '';
  const at = new Date(b.payBy);
  const t = at.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' });
  const day = venueNow(at).today !== venueNow().today ? ' ' + at.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' }) : '';
  return at.getTime() < Date.now() ? `เลยเวลาชำระ (${t}${day})` : `ต้องชำระภายใน ${t}${day}`;
}

/** Set menus and slip status line for an event booking (nothing for other bookings). */
export function EventInfo({ b }: { b: Booking }) {
  if (!b.menu) return null;
  const by = payByText(b);
  return (
    <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, fontSize: 12 }}>
      <span style={{ fontWeight: 600, color: '#6B4A12' }}>★ {menuText(b.menu)}</span>
      {b.slipAt && !b.deposit && <span style={{ fontWeight: 600, color: '#FFFFFF', background: '#1F6B3A', borderRadius: 4, padding: '1px 6px' }}>ได้รับสลิปแล้ว</span>}
      {by && <span style={{ color: by.startsWith('เลย') ? C.danger : '#8A6212' }}>{by}</span>}
    </span>
  );
}

/** "ดูสลิป" button: opens the guest's slip photo over the page. */
export function SlipButton({ b, style }: { b: Booking; style?: CSSProperties }) {
  const [img, setImg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!img) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setImg(null); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [img]);
  if (!b.slipAt) return null;
  const open = async () => {
    setBusy(true);
    try { setImg((await api.slip(b.id)).image); } catch (e) { window.alert((e as Error).message); }
    setBusy(false);
  };
  return (
    <>
      <button onClick={() => void open()} disabled={busy} style={{ border: '1px solid #1F6B3A', color: '#1F6B3A', background: '#FFFFFF', borderRadius: 8, padding: '8px 10px', fontSize: 12, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap', ...style }}>{busy ? 'กำลังเปิด…' : 'ดูสลิป'}</button>
      {img && (
        <div role="dialog" aria-modal="true" aria-label={`สลิป ${b.no}`} onClick={() => setImg(null)}
          style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(16,15,13,.85)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 }}>
          <span style={{ color: '#FFFFFF', fontSize: 14, fontWeight: 600 }}>สลิป {b.no} · {b.name} · ยอดชำระ ฿{(b.minSpend ?? 0).toLocaleString('en-US')}</span>
          <img src={img} alt={`สลิป ${b.no}`} onClick={e => e.stopPropagation()} style={{ maxWidth: '100%', maxHeight: 'calc(100% - 80px)', objectFit: 'contain', borderRadius: 8, background: '#FFFFFF' }} />
          <button onClick={() => setImg(null)} style={{ border: 0, borderRadius: 8, padding: '8px 18px', fontSize: 13, cursor: 'pointer' }}>ปิด</button>
        </div>
      )}
    </>
  );
}
