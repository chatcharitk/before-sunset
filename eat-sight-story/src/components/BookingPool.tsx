import { store, useApp } from '../store';
import { C, MONO, seg } from '../lib/constants';
import { live } from '../lib/seed';
import { TODAY } from '../lib/time';
import { blankForm } from '../lib/seed';

const FILTERS: ['open' | 'all', string][] = [['open', 'รอจัดโต๊ะ'], ['all', 'ทั้งหมด']];

export default function BookingPool() {
  const s = useApp();
  const dayB = s.bookings.filter(b => b.date === s.date);
  const list = (s.filter === 'open' ? dayB.filter(b => live(b) && b.status === 'confirmed' && store.seats(b) < b.pax) : dayB).slice().sort((a, b) => a.start - b.start);

  return (
    <aside style={{ borderRight: `1px solid ${C.line}`, display: 'flex', flexDirection: 'column', minHeight: 0, background: C.bg }}>
      <div style={{ padding: '16px 16px 10px', display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, whiteSpace: 'nowrap' }}>
          <span style={{ fontWeight: 600, fontSize: 18 }}>รายการจอง</span>
          <span style={{ fontFamily: MONO, fontSize: 12, color: C.muted }}>{list.length}</span>
        </div>
        <div style={{ display: 'flex', gap: 2, background: C.seg, padding: 3, borderRadius: 8 }}>
          {FILTERS.map(([k, l]) => (
            <button key={k} onClick={() => store.setState({ filter: k })}
              style={{ flex: 1, border: 0, borderRadius: 6, padding: '6px 0', fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap', cursor: 'pointer', ...seg(s.filter === k) }}>{l}</button>
          ))}
        </div>
        <button onClick={() => store.setState({ screen: 'form', form: { ...blankForm(), date: s.date >= TODAY ? s.date : TODAY } })}
          style={{ border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 8, padding: 9, fontSize: 13, color: C.ink, cursor: 'pointer' }}>+ บันทึกการจอง</button>
      </div>
      <div style={{ flex: 1, overflow: 'auto', padding: '0 16px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {list.map(b => {
          const d = store.dec(b), sel = b.id === s.selB, can = live(b) && b.status !== 'done';
          return (
            <div key={b.id} draggable={can} onDragStart={e => store.startDnd(b.id, e)} onDragEnd={store.endDnd}
              onClick={() => store.setState({ selB: b.id, edit: false, draft: null })}
              style={{ background: '#FFFFFF', border: `1px solid ${sel ? C.ink : C.line}`, boxShadow: sel ? `0 0 0 1px ${C.ink}` : 'none', borderRadius: 12, padding: '11px 13px', display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', minWidth: 0, gap: 6, cursor: can ? 'grab' : 'pointer', opacity: s.dragging === b.id ? 0.4 : live(b) ? 1 : 0.6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ flex: 'none', fontFamily: MONO, fontSize: 12.5, fontWeight: 500 }}>{d.timeText}</span>
                <span style={{ flex: 1 }} />
                <span style={{ flex: 'none', fontSize: 12, whiteSpace: 'nowrap', background: C.ink, color: '#FFFFFF', borderRadius: 20, padding: '2px 8px' }}>{b.pax} คน</span>
              </div>
              <span style={{ fontSize: 14, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textDecoration: b.status === 'cancelled' ? 'line-through' : 'none' }}>{b.name}</span>
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px 8px', fontSize: 12 }}>
                <span style={{ padding: '2px 7px', borderRadius: 4, fontWeight: 500, whiteSpace: 'nowrap', background: d.chBg, color: d.chColor }}>{d.chLabel}</span>
                <span style={{ color: d.stColor, fontWeight: 500 }}>{d.statusText}</span>
                {d.hasDep && <span style={{ padding: '2px 7px', borderRadius: 4, fontWeight: 500, whiteSpace: 'nowrap', background: '#D3E6E2', color: '#1E5E57' }}>{d.depShort}</span>}
              </div>
              <span style={{ fontFamily: MONO, fontSize: 11, color: C.faint }}>{b.no}</span>
            </div>
          );
        })}
        {list.length === 0 && s.filter === 'open' && (
          <div style={{ fontSize: 13, color: C.muted, textAlign: 'center', padding: '30px 10px' }}>ทุกการจองของวันนี้มีโต๊ะแล้ว</div>
        )}
      </div>
    </aside>
  );
}
