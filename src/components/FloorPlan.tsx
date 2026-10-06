import { useLayoutEffect, useRef, useState } from 'react';
import type { Booking, Table } from '../types';
import { CONFIG } from '../config';
import { TIME_MAX, TIME_MIN, store, useApp } from '../store';
import NowButton from './NowButton';
import { C, MONO, seg } from '../lib/constants';
import { ROOMS, RS, chairSpots, tableSize } from '../lib/floor';
import { live } from '../../shared/rules';
import { clock, hm } from '../lib/time';
import { FLOOR_LEGEND, SOON, STATUS } from '../lib/status';
import Legend from './Legend';

/** Floor plan aspect (width / height) from the venue drawings. */
const RATIO = 1488 / 2125;
/** Reference plan width the font and chair sizes were designed at. */
const BASE_W = 640;

/** Largest plan size that fits inside the element, keeping the aspect ratio. */
function useFit() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const measure = () => {
      const w = Math.floor(Math.min(el.clientWidth, el.clientHeight * RATIO));
      setSize(p => (p.w === w ? p : { w, h: Math.floor(w / RATIO) }));
    };
    measure(); // before first paint, so the plan never flashes at zero size
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, ...size };
}

export default function FloorPlan() {
  const s = useApp();
  const tables = store.tablesFor(s.date);
  const dayLive = s.bookings.filter(b => b.date === s.date && live(b));
  const selB = s.bookings.find(b => b.id === s.selB && b.date === s.date);
  const T = s.time;
  // A checked-in party still holds its table past the booked end until it's settled.
  const endOf = (b: Booking) => (b.status === 'seated' && b.date === clock.today ? Math.max(b.start + b.dur, clock.now + 1) : b.start + b.dur);
  const activeAt = (t: Table) => dayLive.find(b => store.eff(b).includes(t.id) && b.start <= T && T < endOf(b));
  const nextAt = (t: Table) => dayLive.filter(b => store.eff(b).includes(t.id) && b.start > T && b.start <= T + 90).sort((a, b) => a.start - b.start)[0] as Booking | undefined;
  const floorFree = (f: number) => tables.filter(t => t.floor === f && !activeAt(t)).reduce((a, t) => a + t.seats, 0);
  const floorAll = (f: number) => tables.filter(t => t.floor === f).reduce((a, t) => a + t.seats, 0);
  const editId = store.layoutId(s.date);
  const rooms = ROOMS[s.floor].filter(r => CONFIG.showRooms || r.k === 'river' || r.k === 'zone' || r.k === 'glass');

  const toggleEdit = () => (s.edit ? store.stopEdit() : store.startEdit());
  const fit = useFit();
  const k = fit.w ? fit.w / BASE_W : 1;
  /** Font size scaled with the plan (gentler than the plan itself so labels stay readable), never below 9px. */
  const px = (n: number) => Math.max(9, +(n * Math.min(1.2, k ** 0.6)).toFixed(1));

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
                onClick={() => { if (!s.edit && editId !== id) void store.useLayout(s.date, id); }}
                style={{ border: 0, borderRadius: 6, padding: '7px 10px', fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap', cursor: 'pointer', ...seg(editId === id) }}>{s.layouts[id].name}</button>
            ))}
          </div>
        </div>
        <button onClick={toggleEdit}
          style={{ marginLeft: 'auto', border: `1px solid ${C.ink}`, borderRadius: 8, padding: '7px 12px', fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', cursor: 'pointer', background: s.edit ? C.ink : 'transparent', color: s.edit ? '#FFFFFF' : C.ink }}>
          {s.edit ? 'ปิดการแก้ไข' : 'แก้ไขผังโต๊ะ'}
        </button>
      </div>

      <div style={{ flex: 1, minHeight: 0, display: 'flex', gap: 14 }}>
        <div ref={fit.ref} style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div ref={el => { store.floorEl = el; }}
            style={{ position: 'relative', flex: 'none', width: fit.w, height: fit.h, visibility: fit.w ? 'visible' : 'hidden', background: '#FFFFFF', border: '1px solid #D6D3CC', borderRadius: 6, overflow: 'hidden', userSelect: 'none' }}>
            {rooms.map((r, i) => {
              const [bg, border, radius, color, fs, fw] = RS[r.k];
              return (
                <div key={i} style={{ position: 'absolute', left: r.l + '%', top: r.t + '%', width: r.w + '%', height: r.h + '%', background: bg, border, borderRadius: radius, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', fontSize: px(parseFloat(fs)), fontWeight: fw, color, writingMode: r.v ? 'vertical-rl' : 'horizontal-tb', overflow: 'hidden', lineHeight: 1.2 }}>
                  {r.label || ''}
                </div>
              );
            })}
            {tables.filter(t => t.floor === s.floor).map(t => {
              const sz = tableSize(t), b = s.edit ? undefined : activeAt(t), nx = !s.edit && !b ? nextAt(t) : undefined;
              const st = b ? STATUS[store.disp(b).k] : null;
              const bg = st ? st.fill : '#FFFFFF', color = st ? st.ink : C.ink;
              const sel = (selB && store.eff(selB).includes(t.id)) || (s.edit && s.selT === t.id), over = s.dragOver === t.id;
              const border = s.edit ? '1.5px dashed #8A877F' : !st ? (nx ? `2px solid ${SOON}` : `1.5px solid ${C.ink}`) : '1.5px solid transparent';
              const ring = over ? `0 0 0 3px #FFFFFF, 0 0 0 5px ${C.teal}` : sel ? `0 0 0 3px #FFFFFF, 0 0 0 5px ${C.ink}` : st?.ring ? `0 0 0 2px ${st.ring}` : 'none';
              return (
                <div key={t.id} {...store.dropTargetHandlers(t.id, !s.edit)} onPointerDown={e => store.startMove(t, e)}
                  onClick={() => { if (s.edit) return; const bb = b || nx; store.setState({ selB: bb ? bb.id : null }); }}
                  style={{ position: 'absolute', left: t.x + '%', top: t.y + '%', width: sz.w + '%', height: sz.h + '%', transform: `translate(-50%,-50%) rotate(${t.rot}deg)`, cursor: s.edit ? 'move' : 'pointer', touchAction: 'none' }}>
                  {chairSpots(t, k).map((c, i) => (
                    <span key={i} style={{ position: 'absolute', left: c.l, top: c.t, width: c.w, height: c.h, transform: 'translate(-50%,-50%)', borderRadius: 4 * k, background: st ? st.fill : '#FFFFFF', opacity: st ? 0.45 : 1, border: `1px solid ${st ? st.fill : '#8A877F'}` }} />
                  ))}
                  <div style={{ position: 'absolute', inset: 0, background: bg, border, borderRadius: t.shape === 'round' ? '50%' : 8 * k, boxShadow: ring, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                    <div style={{ transform: `rotate(${-t.rot}deg)`, display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.15, color, pointerEvents: 'none' }}>
                      <span style={{ fontFamily: MONO, fontSize: px(12), fontWeight: 600 }}>{t.label}</span>
                      <span style={{ fontSize: px(11), fontWeight: 500, whiteSpace: 'nowrap', opacity: 0.9 }}>{b ? `${b.pax}/${t.seats}` : nx ? `→${hm(nx.start)}` : `${t.seats} ที่`}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div style={{ width: 188, flex: 'none', display: 'flex', flexDirection: 'column', gap: 12, overflow: 'auto' }}>
          <div style={{ display: 'grid', gap: 8, background: '#FFFFFF', border: `1px solid ${C.line3}`, borderRadius: 12, padding: 12 }}>
            <span style={{ fontSize: 12, color: C.muted }}>แสดงเวลา</span>
            <span style={{ fontFamily: MONO, fontSize: 26, fontWeight: 500, lineHeight: 1 }}>{hm(T)}</span>
            <input type="range" min={TIME_MIN} max={TIME_MAX} step={15} value={T} onChange={e => store.setState({ time: +e.target.value })} style={{ width: '100%' }} aria-label="แสดงเวลา" />
            <NowButton />
          </div>
          <div style={{ display: 'grid', gap: 10, background: '#FFFFFF', border: `1px solid ${C.line3}`, borderRadius: 12, padding: 12 }}>
            {s.edit
              ? <span style={{ fontSize: 12, color: C.muted, lineHeight: 1.6 }}>โหมดแก้ไขผัง: ลากโต๊ะเพื่อย้าย · คลิกโต๊ะเพื่อแก้ชื่อและที่นั่งที่แผงด้านขวา</span>
              : <><span style={{ fontSize: 12, fontWeight: 600, color: C.ink }}>สถานะโต๊ะ ณ {hm(T)}</span><Legend items={FLOOR_LEGEND} column /></>}
          </div>
        </div>
      </div>
    </>
  );
}
