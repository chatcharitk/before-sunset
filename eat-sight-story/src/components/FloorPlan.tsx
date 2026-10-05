import type { Booking, DispKind, Table } from '../types';
import { CONFIG } from '../config';
import { store, useApp } from '../store';
import { C, MONO, seg } from '../lib/constants';
import { ROOMS, RS, chairSpots, tableSize } from '../lib/floor';
import { live } from '../lib/seed';
import { NOW, TODAY, fmtD, hm } from '../lib/time';

const TABLE_FILL: Partial<Record<DispKind | 'free', [string, string]>> = {
  free: ['#FFFFFF', '#1C1B19'], partial: ['#E3B26A', '#1C1B19'], confirmed: ['#B8471C', '#fff'], late: ['#B8471C', '#fff'],
  seated: ['#2E5B57', '#fff'], over: ['#2E5B57', '#fff'], done: ['#E3E1DC', '#6B6862'],
};

export default function FloorPlan() {
  const s = useApp();
  const tables = store.tablesFor(s.date);
  const dayLive = s.bookings.filter(b => b.date === s.date && live(b));
  const selB = s.bookings.find(b => b.id === s.selB && b.date === s.date);
  const T = s.time;
  const activeAt = (t: Table) => dayLive.find(b => store.eff(b).includes(t.id) && b.start <= T && T < b.start + b.dur);
  const nextAt = (t: Table) => dayLive.filter(b => store.eff(b).includes(t.id) && b.start > T && b.start <= T + 90).sort((a, b) => a.start - b.start)[0] as Booking | undefined;
  const floorFree = (f: number) => tables.filter(t => t.floor === f && !activeAt(t)).reduce((a, t) => a + t.seats, 0);
  const floorAll = (f: number) => tables.filter(t => t.floor === f).reduce((a, t) => a + t.seats, 0);
  const editId = store.layoutId(s.date);
  const rooms = ROOMS[s.floor].filter(r => CONFIG.showRooms || r.k === 'river' || r.k === 'zone' || r.k === 'glass');

  const toggleEdit = () => s.edit
    ? store.setState({ edit: false, draft: null, selT: null })
    : store.setState({ edit: true, draft: structuredClone(s.layouts[editId].tables), selT: null, selB: null });

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 2, background: C.seg, padding: 3, borderRadius: 8 }}>
          {[1, 2].map(k => (
            <button key={k} onClick={() => store.setState({ floor: k, selT: null })}
              style={{ border: 0, borderRadius: 6, padding: '7px 12px', fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', cursor: 'pointer', ...seg(s.floor === k), display: 'flex', gap: 8, alignItems: 'baseline' }}>
              ชั้น {k}<span style={{ fontSize: 11, opacity: 0.75 }}>ว่าง {floorFree(k)} / {floorAll(k)}</span>
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: C.muted }}>
          <span style={{ whiteSpace: 'nowrap' }}>ผังโต๊ะ</span>
          <div style={{ display: 'flex', gap: 2, background: C.seg, padding: 3, borderRadius: 8, flexWrap: 'wrap' }}>
            {Object.keys(s.layouts).map(id => (
              <button key={id}
                onClick={() => {
                  if (s.edit) return;
                  store.setState(x => ({ dayLayout: { ...x.dayLayout, [s.date]: id } }));
                  store.say(`ใช้ผัง “${s.layouts[id].name}” สำหรับ ${fmtD(s.date)}`);
                }}
                style={{ border: 0, borderRadius: 6, padding: '7px 10px', fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap', cursor: 'pointer', ...seg(editId === id) }}>{s.layouts[id].name}</button>
            ))}
          </div>
        </div>
        <button onClick={toggleEdit}
          style={{ marginLeft: 'auto', border: `1px solid ${C.ink}`, borderRadius: 8, padding: '7px 12px', fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', cursor: 'pointer', background: s.edit ? C.ink : 'transparent', color: s.edit ? '#FFFFFF' : C.ink }}>
          {s.edit ? 'ปิดการแก้ไข' : 'แก้ไขผังโต๊ะ'}
        </button>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, background: '#FFFFFF', border: `1px solid ${C.line3}`, borderRadius: 12, padding: '8px 14px' }}>
        <span style={{ fontSize: 12, color: C.muted, whiteSpace: 'nowrap' }}>แสดงเวลา</span>
        <span style={{ fontFamily: MONO, fontSize: 18, fontWeight: 500, minWidth: 52 }}>{hm(T)}</span>
        <input type="range" min={660} max={1320} step={15} value={T} onChange={e => store.setState({ time: +e.target.value })} style={{ flex: 1, minWidth: 80 }} />
        {s.date === TODAY && (
          <button onClick={() => store.setState({ time: Math.ceil(NOW / 15) * 15 })}
            style={{ border: `1px solid ${C.line2}`, borderRadius: 8, background: '#FFFFFF', padding: '6px 10px', fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' }}>ตอนนี้</button>
        )}
      </div>

      <div style={{ flex: 1, minHeight: 0, overflow: 'auto', display: 'flex', alignItems: 'flex-start', justifyContent: 'center' }}>
        <div ref={el => { store.floorEl = el; }}
          style={{ position: 'relative', flex: 'none', width: '100%', maxWidth: 640, minWidth: 440, aspectRatio: '1488/2125', background: '#FFFFFF', border: '1px solid #D6D3CC', borderRadius: 6, overflow: 'hidden', userSelect: 'none' }}>
          {rooms.map((r, i) => {
            const [bg, border, radius, color, fs, fw] = RS[r.k];
            return (
              <div key={i} style={{ position: 'absolute', left: r.l + '%', top: r.t + '%', width: r.w + '%', height: r.h + '%', background: bg, border, borderRadius: radius, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', fontSize: fs, fontWeight: fw, color, writingMode: r.v ? 'vertical-rl' : 'horizontal-tb', overflow: 'hidden', lineHeight: 1.2 }}>
                {r.label || ''}
              </div>
            );
          })}
          {tables.filter(t => t.floor === s.floor).map(t => {
            const sz = tableSize(t), b = s.edit ? undefined : activeAt(t), nx = !s.edit && !b ? nextAt(t) : undefined;
            const k = b ? store.disp(b).k : 'free';
            const [bg, color] = TABLE_FILL[k] || ['#B8471C', '#fff'];
            const sel = (selB && store.eff(selB).includes(t.id)) || (s.edit && s.selT === t.id), over = s.dragOver === t.id;
            const border = s.edit ? '1.5px dashed #8A877F' : k === 'free' ? (nx ? `2px solid ${C.accent}` : `1.5px solid ${C.ink}`) : '1.5px solid transparent';
            const ring = over ? `0 0 0 3px #FFFFFF, 0 0 0 5px ${C.teal}` : sel ? `0 0 0 3px #FFFFFF, 0 0 0 5px ${C.ink}` : k === 'over' || k === 'late' ? `0 0 0 2px ${C.danger}` : 'none';
            return (
              <div key={t.id} {...store.dropTargetHandlers(t.id, !s.edit)} onPointerDown={e => store.startMove(t, e)}
                onClick={() => { if (s.edit) return; const bb = b || nx; store.setState({ selB: bb ? bb.id : null }); }}
                style={{ position: 'absolute', left: t.x + '%', top: t.y + '%', width: sz.w + '%', height: sz.h + '%', transform: `translate(-50%,-50%) rotate(${t.rot}deg)`, cursor: s.edit ? 'move' : 'pointer', touchAction: 'none' }}>
                {chairSpots(t).map((c, i) => (
                  <span key={i} style={{ position: 'absolute', left: c.l, top: c.t, width: c.w, height: c.h, transform: 'translate(-50%,-50%)', borderRadius: 4, background: b ? '#E9C3AA' : '#FFFFFF', border: `1px solid ${b ? '#D9A688' : '#8A877F'}` }} />
                ))}
                <div style={{ position: 'absolute', inset: 0, background: bg, border, borderRadius: t.shape === 'round' ? '50%' : 8, boxShadow: ring, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                  <div style={{ transform: `rotate(${-t.rot}deg)`, display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.15, color, pointerEvents: 'none' }}>
                    <span style={{ fontFamily: MONO, fontSize: 12, fontWeight: 600 }}>{t.label}</span>
                    <span style={{ fontSize: 11, fontWeight: 500, whiteSpace: 'nowrap', opacity: 0.9 }}>{b ? `${b.pax}/${t.seats}` : nx ? `→${hm(nx.start)}` : `${t.seats} ที่`}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
