import { store } from '../store';
import { C, MONO } from '../lib/constants';
import { clock, hm } from '../lib/time';

/** Jumps to today at the current time. */
export default function NowButton() {
  return (
    <button onClick={() => store.goNow()} title={`ไปที่วันนี้ เวลา ${hm(clock.now)}`}
      style={{ display: 'flex', alignItems: 'center', gap: 6, border: `1px solid ${C.danger}`, borderRadius: 8, background: '#FFFFFF', color: C.danger, padding: '6px 10px', fontSize: 12, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>
      <span style={{ width: 7, height: 7, borderRadius: 4, background: C.danger }} />
      ตอนนี้ <span style={{ fontFamily: MONO, fontWeight: 500 }}>{hm(clock.now)}</span>
    </button>
  );
}
