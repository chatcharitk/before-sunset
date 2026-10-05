import type { Screen } from '../types';
import { store, useApp } from '../store';
import { C, MONO } from '../lib/constants';
import { clock, fmtD, hm } from '../lib/time';

const NAV: [Screen, string][] = [['timeline', 'ไทม์ไลน์'], ['floor', 'ผังโต๊ะ'], ['form', 'บันทึกการจอง'], ['history', 'ประวัติ'], ['guest', 'หน้าจองลูกค้า']];

export default function Header() {
  const { screen } = useApp();
  return (
    <header style={{ display: 'flex', alignItems: 'center', gap: '16px 24px', padding: '12px 20px', borderBottom: `1px solid ${C.line}`, background: '#FFFFFF', flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, whiteSpace: 'nowrap' }}>
        <span style={{ fontWeight: 700, fontSize: 18 }}>Eat Sight Story</span>
        <span style={{ fontSize: 12, color: C.muted }}>ระบบจัดการโต๊ะ</span>
      </div>
      <nav style={{ display: 'flex', gap: 2, background: C.seg, padding: 3, borderRadius: 10, flexWrap: 'wrap' }}>
        {NAV.map(([k, l]) => {
          const a = screen === k;
          return (
            <button key={k} onClick={() => store.go(k)}
              style={{ border: 0, borderRadius: 7, padding: '7px 12px', fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', cursor: 'pointer', background: a ? '#FFFFFF' : 'transparent', color: C.ink, boxShadow: a ? '0 1px 2px rgba(28,27,25,.15)' : 'none' }}>
              {l}
            </button>
          );
        })}
      </nav>
      <span style={{ marginLeft: 'auto', fontSize: 12, color: C.muted, whiteSpace: 'nowrap' }}>
        ขณะนี้ · {fmtD(clock.today)} <span style={{ fontFamily: MONO }}>{hm(clock.now)}</span>
      </span>
      <button onClick={() => store.logout()} style={{ border: `1px solid ${C.line2}`, borderRadius: 8, background: '#FFFFFF', padding: '6px 10px', fontSize: 12, color: C.muted, cursor: 'pointer', whiteSpace: 'nowrap' }}>ออกจากระบบ</button>
    </header>
  );
}
