import { useState } from 'react';
import type { AppState, Booking } from '../types';
import { blankForm, store, useApp } from '../store';
import { C, MONO } from '../lib/constants';
import { live } from '../../shared/rules';
import { clock } from '../lib/time';
import { STATUS } from '../lib/status';
import { GROUPS, URGENCY, groupOf, type PoolGroup } from '../lib/pool';

const EMPTY: Record<AppState['filter'], string> = {
  all: 'ยังไม่มีการจองในวันนี้',
  attention: 'ไม่มีอะไรต้องดูแล — ทุกการจองมีโต๊ะครบแล้ว',
  upcoming: 'ไม่มีลูกค้าที่รอมา',
  seated: 'ยังไม่มีลูกค้า Check in',
  closed: 'ยังไม่มีรายการที่จบแล้ว',
};

export default function BookingPool() {
  const s = useApp();
  const [closedOpen, setClosedOpen] = useState(false);
  const q = s.poolQ.trim().toLowerCase();
  const dayB = s.bookings.filter(b => b.date === s.date);
  const rows = dayB
    .filter(b => !q || `${b.name} ${b.phone} ${b.no}`.toLowerCase().includes(q))
    .map(b => ({ b, k: store.disp(b).k }))
    .map(r => ({ ...r, g: groupOf(r.k) }));
  const byGroup = (g: PoolGroup) => rows.filter(r => r.g === g)
    .sort((x, y) => (g === 'attention' ? (URGENCY[x.k] ?? 9) - (URGENCY[y.k] ?? 9) : 0) || x.b.start - y.b.start);
  const count = (g: AppState['filter']) => (g === 'all' ? rows.length : rows.filter(r => r.g === g).length);
  const liveDay = dayB.filter(live);

  const filters: { key: AppState['filter']; label: string; color?: string }[] = [
    { key: 'all', label: 'ทั้งหมด' },
    ...GROUPS.map(g => ({ key: g.key, label: g.label, color: g.color })),
  ];

  return (
    <aside style={{ borderRight: `1px solid ${C.line}`, display: 'flex', flexDirection: 'column', minHeight: 0, background: C.bg }}>
      <div style={{ padding: '16px 16px 10px', display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, whiteSpace: 'nowrap' }}>
          <span style={{ fontWeight: 600, fontSize: 18 }}>รายการจอง</span>
          <span style={{ fontSize: 12, color: C.muted }}>{liveDay.length} จอง · {liveDay.reduce((a, b) => a + b.pax, 0)} คน</span>
        </div>
        <input value={s.poolQ} onChange={e => store.setState({ poolQ: e.target.value })} placeholder="ค้นหาชื่อ เบอร์ หรือเลขที่จอง" type="search"
          style={{ border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 8, padding: '8px 10px', fontSize: 13, color: C.ink, minWidth: 0 }} />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {filters.map(f => {
            const a = s.filter === f.key, n = count(f.key);
            return (
              <button key={f.key} onClick={() => store.setState({ filter: f.key })} aria-pressed={a}
                style={{ display: 'flex', alignItems: 'center', gap: 5, border: `1px solid ${a ? C.ink : C.line2}`, borderRadius: 20, padding: '5px 9px', fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap', cursor: 'pointer', background: a ? C.ink : '#FFFFFF', color: a ? '#FFFFFF' : C.ink }}>
                {f.color && <span style={{ width: 7, height: 7, borderRadius: 4, background: f.color, boxShadow: a ? '0 0 0 1.5px #FFFFFF' : 'none' }} />}
                {f.label}
                <span style={{ fontFamily: MONO, fontSize: 11, opacity: n ? 0.8 : 0.4 }}>{n}</span>
              </button>
            );
          })}
        </div>
        <button onClick={() => store.go('form', { form: { ...blankForm(), date: s.date >= clock.today ? s.date : clock.today } })}
          style={{ border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 8, padding: 9, fontSize: 13, color: C.ink, cursor: 'pointer' }}>+ บันทึกการจอง</button>
      </div>

      <div style={{ flex: 1, overflow: 'auto', padding: '0 16px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {s.filter === 'all'
          ? GROUPS.map(g => {
            const list = byGroup(g.key); if (!list.length) return null;
            const collapsed = g.key === 'closed' && !closedOpen && !q;
            return (
              <section key={g.key} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button onClick={() => g.key === 'closed' && setClosedOpen(o => !o)}
                  style={{ display: 'flex', alignItems: 'center', gap: 7, border: 0, background: 'transparent', padding: '8px 2px 2px', cursor: g.key === 'closed' ? 'pointer' : 'default', color: C.ink, textAlign: 'left' }}>
                  <span style={{ width: 8, height: 8, borderRadius: 4, background: g.color, flex: 'none' }} />
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{g.label}</span>
                  <span style={{ fontSize: 12, color: C.muted }}>{list.length} · {list.reduce((a, r) => a + r.b.pax, 0)} คน</span>
                  {g.key === 'closed' && <span style={{ marginLeft: 'auto', fontSize: 12, color: C.muted }}>{collapsed ? 'แสดง ▾' : 'ซ่อน ▴'}</span>}
                </button>
                {!collapsed && list.map(r => <Card key={r.b.id} b={r.b} s={s} />)}
              </section>
            );
          })
          : byGroup(s.filter).map(r => <Card key={r.b.id} b={r.b} s={s} />)}
        {count(s.filter) === 0 && (
          <div style={{ fontSize: 13, color: C.muted, textAlign: 'center', padding: '30px 10px', lineHeight: 1.6 }}>{q ? `ไม่พบ “${s.poolQ.trim()}”` : EMPTY[s.filter]}</div>
        )}
      </div>
    </aside>
  );
}

function Card({ b, s }: { b: Booking; s: AppState }) {
  const d = store.dec(b), st = STATUS[store.disp(b).k];
  const sel = b.id === s.selB, can = live(b) && b.status !== 'done';
  return (
    <div draggable={can} onDragStart={e => store.startDnd(b.id, e)} onDragEnd={store.endDnd}
      onClick={() => store.setState({ selB: b.id, edit: false, draft: null })}
      style={{ background: '#FFFFFF', borderStyle: 'solid', borderWidth: '1px 1px 1px 4px', borderColor: `${sel ? C.ink : C.line} ${sel ? C.ink : C.line} ${sel ? C.ink : C.line} ${st.ring || st.fill}`, boxShadow: sel ? `0 0 0 1px ${C.ink}` : 'none', borderRadius: 12, padding: '10px 12px 10px 11px', display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', minWidth: 0, gap: 5, cursor: can ? 'grab' : 'pointer', opacity: s.dragging === b.id ? 0.4 : live(b) ? 1 : 0.65 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ flex: 'none', fontFamily: MONO, fontSize: 12.5, fontWeight: 500 }}>{d.timeText}</span>
        <span style={{ flex: 1 }} />
        <span style={{ flex: 'none', fontSize: 12, whiteSpace: 'nowrap', background: C.ink, color: '#FFFFFF', borderRadius: 20, padding: '2px 8px' }}>{b.pax} คน</span>
      </div>
      <span style={{ fontSize: 14, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textDecoration: b.status === 'cancelled' ? 'line-through' : 'none' }}>{b.name}</span>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px 6px', fontSize: 12 }}>
        <span style={{ padding: '2px 7px', borderRadius: 4, fontWeight: 600, background: d.stBg, color: d.stColor }}>{d.statusText}</span>
        <span style={{ padding: '2px 7px', borderRadius: 4, fontWeight: 500, whiteSpace: 'nowrap', background: d.chBg, color: d.chColor }}>{d.chLabel}</span>
        {d.hasDep && <span style={{ padding: '2px 7px', borderRadius: 4, fontWeight: 500, whiteSpace: 'nowrap', background: '#D3E6E2', color: '#1E5E57' }}>{d.depShort}</span>}
      </div>
      {b.note && <span style={{ fontSize: 12, color: C.muted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>📝 {b.note}</span>}
      <span style={{ fontFamily: MONO, fontSize: 11, color: C.faint }}>{b.no}</span>
    </div>
  );
}
