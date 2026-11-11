import type { Mode, Screen } from '../types';
import { store, useApp } from '../store';
import { C, MONO } from '../lib/constants';
import { clock, fmtD, hm } from '../lib/time';

const NAV: [Screen, string][] = [['form', 'บันทึกการจอง'], ['timeline', 'ไทม์ไลน์'], ['floor', 'ผังโต๊ะ'], ['payments', 'รอชำระ'], ['history', 'ประวัติ'], ['settings', 'ตั้งค่า']];
const MODES: [Mode, string][] = [['plan', 'วางแผน'], ['live', 'Live']];

export default function Header() {
  const { screen, mode } = useApp();
  const isLive = mode === 'live';
  const unpaid = store.pendingList().length;
  return (
    <header style={{ display: 'flex', alignItems: 'center', gap: '10px 20px', padding: '10px 16px', borderBottom: `1px solid ${C.line}`, background: isLive ? C.ink : '#FFFFFF', color: isLive ? '#FFFFFF' : C.ink, flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, whiteSpace: 'nowrap' }}>
        <span style={{ fontWeight: 700, fontSize: 18 }}>Eat Sight Story</span>
        {!isLive && <span style={{ fontSize: 12, color: C.muted }}>ระบบจัดการโต๊ะ</span>}
      </div>
      <div role="tablist" aria-label="โหมด" style={{ display: 'flex', gap: 2, background: isLive ? 'rgba(255,255,255,.14)' : C.seg, padding: 3, borderRadius: 10 }}>
        {MODES.map(([k, l]) => {
          const a = mode === k;
          return (
            <button key={k} role="tab" aria-selected={a} onClick={() => !a && store.setMode(k)}
              style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 36, border: 0, borderRadius: 7, padding: '0 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer', background: a ? '#FFFFFF' : 'transparent', color: a ? C.ink : isLive ? '#FFFFFF' : C.ink }}>
              {k === 'live' && <span style={{ width: 8, height: 8, borderRadius: 4, background: a ? C.danger : isLive ? '#FFFFFF' : C.muted }} />}{l}
            </button>
          );
        })}
      </div>
      {!isLive && (
        <nav style={{ display: 'flex', gap: 2, background: C.seg, padding: 3, borderRadius: 10, flexWrap: 'wrap' }}>
          {NAV.map(([k, l]) => {
            const a = screen === k;
            return (
              <button key={k} onClick={() => store.go(k)}
                style={{ display: 'flex', alignItems: 'center', gap: 6, border: 0, borderRadius: 7, padding: '7px 12px', fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', cursor: 'pointer', background: a ? '#FFFFFF' : 'transparent', color: C.ink, boxShadow: a ? '0 1px 2px rgba(28,27,25,.15)' : 'none' }}>
                {l}
                {k === 'payments' && unpaid > 0 && <span style={{ minWidth: 18, height: 18, borderRadius: 9, padding: '0 5px', background: '#7A5BA6', color: '#FFFFFF', fontSize: 11, fontWeight: 600, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{unpaid}</span>}
              </button>
            );
          })}
        </nav>
      )}
      <span style={{ marginLeft: 'auto', fontSize: isLive ? 14 : 12, color: isLive ? 'rgba(255,255,255,.75)' : C.muted, whiteSpace: 'nowrap', display: 'flex', alignItems: 'baseline', gap: 8 }}>
        {isLive ? 'วันนี้' : 'ขณะนี้'} · {fmtD(clock.today)}
        <span style={{ fontFamily: MONO, fontSize: isLive ? 24 : 12, fontWeight: isLive ? 600 : 400, color: isLive ? '#FFFFFF' : C.muted }}>{hm(clock.now)}</span>
      </span>
      <button onClick={() => store.logout()} style={{ border: `1px solid ${isLive ? 'rgba(255,255,255,.3)' : C.line2}`, borderRadius: 8, background: 'transparent', padding: '6px 10px', fontSize: 12, color: isLive ? 'rgba(255,255,255,.8)' : C.muted, cursor: 'pointer', whiteSpace: 'nowrap' }}>ออกจากระบบ</button>
    </header>
  );
}
