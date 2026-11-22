import { useLayoutEffect, useRef, useState } from 'react';
import type { Booking, Table } from '../types';
import { TIME_MAX, TIME_MIN, store, useApp } from '../store';
import NowButton from './NowButton';
import { C, MONO, seg } from '../lib/constants';
import { FLOORS, FULL_VIEW, PLAN_RATIO, RS, chairSpots, planRooms, planView, tableSize, viewRatio } from '../lib/floor';
import { ZONE_COLOR, ZONE_NAME, live, tableZone } from '../../shared/rules';
import { clock, hm } from '../lib/time';
import { FLOOR_KEY, LATER, SOON, STATUS } from '../lib/status';
import FloorLegend from './FloorLegend';

/** Reference full-plan width the font and chair sizes were designed at. */
const BASE_W = 640;

/** Largest box of aspect `ratio` (width / height) that fits inside the element. */
function useFit(ratio: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const measure = () => {
      const w = Math.floor(Math.min(el.clientWidth, el.clientHeight * ratio));
      setSize(p => (p.w === w ? p : { w, h: Math.floor(w / ratio) }));
    };
    measure(); // before first paint, so the plan never flashes at zero size
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ratio]);
  return { ref, ...size };
}

/** Live size of the element. */
function useBox() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const measure = () => setSize(p => (p.w === el.clientWidth && p.h === el.clientHeight ? p : { w: el.clientWidth, h: el.clientHeight }));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, ...size };
}

const GAP = 12;
/** Height of the colour key laid out in rows across `w` px (items are at least 130px wide). */
const keyRowsH = (w: number) => {
  const rows = Math.ceil(FLOOR_KEY.length / Math.max(1, Math.floor((w - 24 + 8) / 138)));
  return rows * 18 + (rows - 1) * 10 + 26;
};

/** `live`: today at the current time, no slider or layout editing; tapping an occupied table opens its booking. */
export default function FloorPlan({ live: isLive = false }: { live?: boolean }) {
  const s = useApp();
  const tables = store.tablesFor(s.date);
  const dayLive = s.bookings.filter(b => b.date === s.date && live(b));
  const selB = s.bookings.find(b => b.id === s.selB && b.date === s.date);
  const T = s.time;
  // A checked-in party still holds its table past the booked end until it's settled.
  const endOf = (b: Booking) => (b.status === 'seated' && b.date === clock.today ? Math.max(b.start + b.dur, clock.now + 1) : b.start + b.dur);
  const activeAt = (t: Table) => dayLive.find(b => store.eff(b).includes(t.id) && b.start <= T && T < endOf(b));
  // Next booking later the same day: shown on a free table so reserved tables never look empty.
  const nextAt = (t: Table) => dayLive.filter(b => store.eff(b).includes(t.id) && b.start > T).sort((a, b) => a.start - b.start)[0] as Booking | undefined;
  const floorFree = (f: number) => tables.filter(t => t.floor === f && !activeAt(t)).reduce((a, t) => a + t.seats, 0);
  const floorAll = (f: number) => tables.filter(t => t.floor === f).reduce((a, t) => a + t.seats, 0);
  const editId = store.layoutId(s.date);
  const rooms = planRooms(s.floor);

  const toggleEdit = () => (s.edit ? store.stopEdit() : store.startEdit());
  // Zoomed to this floor's tables; the whole drawing while editing so tables can go anywhere.
  const floorTables = tables.filter(t => t.floor === s.floor);
  const view = s.edit ? FULL_VIEW : planView(floorTables);
  const ratio = +viewRatio(view).toFixed(3);
  // Controls go wherever the plan doesn't need the room: a slim column beside it on wide screens,
  // above and below it on tall ones. Pick whichever leaves the bigger plan.
  const box = useBox();
  const sideW = isLive ? 170 : 188;
  const sideFit = Math.min(box.w - sideW - GAP, box.h * ratio);
  const topRow = FLOORS.length > 1 || !isLive;
  const stackFit = Math.min(box.w, (box.h - (topRow ? 44 : 0) - keyRowsH(box.w) - (isLive ? 0 : 52) - GAP * (isLive ? 2 : 3)) * ratio);
  const side = sideFit >= stackFit;
  const fit = useFit(ratio);
  const fullW = fit.w * 100 / view.w, fullH = fullW / PLAN_RATIO;
  const k = fit.w ? fullW / BASE_W : 1;
  const door = rooms.find(r => r.k === 'door');
  const doorHidden = !!door && door.t + door.h / 2 > view.y + view.h;
  /** Font size scaled with the plan (gentler than the plan itself so labels stay readable), never below 9px. */
  const px = (n: number) => Math.max(9, +(n * Math.min(1.2, k ** 0.6)).toFixed(1));

  const floorTabs = FLOORS.length > 1 && (
    <div style={{ display: 'flex', flexDirection: side ? 'column' : 'row', gap: 2, background: C.seg, padding: 3, borderRadius: 8, alignSelf: side ? 'stretch' : 'auto' }}>
      {FLOORS.map(k => (
        <button key={k} onClick={() => store.setState({ floor: k, selT: null })}
          style={{ border: 0, borderRadius: 6, padding: side ? '9px 12px' : '7px 12px', fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', cursor: 'pointer', ...seg(s.floor === k), display: 'flex', gap: 8, alignItems: 'baseline', justifyContent: 'space-between' }}>
          ชั้น {k}<span style={{ fontSize: 11, opacity: 0.75 }}>ว่าง {floorFree(k)} / {floorAll(k)}</span>
        </button>
      ))}
    </div>
  );
  const layoutPick = !isLive && (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: C.muted, flexWrap: 'wrap' }}>
      <span style={{ whiteSpace: 'nowrap' }}>ผังโต๊ะ</span>
      <div style={{ display: 'flex', gap: 2, background: C.seg, padding: 3, borderRadius: 8, flexWrap: 'wrap' }}>
        {Object.keys(s.layouts).map(id => (
          <button key={id}
            onClick={() => { if (!s.edit && editId !== id) void store.useLayout(s.date, id); }}
            style={{ border: 0, borderRadius: 6, padding: '7px 10px', fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap', cursor: 'pointer', ...seg(editId === id) }}>{s.layouts[id].name}</button>
        ))}
      </div>
    </div>
  );
  const editBtn = !isLive && (
    <button onClick={toggleEdit}
      style={{ marginLeft: side ? 0 : 'auto', border: `1px solid ${C.ink}`, borderRadius: 8, padding: '7px 12px', fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', cursor: 'pointer', background: s.edit ? C.ink : 'transparent', color: s.edit ? '#FFFFFF' : C.ink }}>
      {s.edit ? 'ปิดการแก้ไข' : 'แก้ไขผังโต๊ะ'}
    </button>
  );
  const card = { background: '#FFFFFF', border: `1px solid ${C.line3}`, borderRadius: 12, padding: 12 } as const;
  const slider = <input type="range" min={TIME_MIN} max={TIME_MAX} step={15} value={T} onChange={e => store.setState({ time: +e.target.value })} style={{ width: '100%', minWidth: 0 }} aria-label="แสดงเวลา" />;
  const timeCtl = !isLive && (side
    ? <div style={{ ...card, display: 'grid', gap: 8 }}>
        <span style={{ fontSize: 12, color: C.muted }}>แสดงเวลา</span>
        <span style={{ fontFamily: MONO, fontSize: 26, fontWeight: 500, lineHeight: 1 }}>{hm(T)}</span>
        {slider}
        <NowButton />
      </div>
    : <div style={{ ...card, padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 12 }}>
        <span style={{ fontSize: 12, color: C.muted, whiteSpace: 'nowrap' }}>แสดงเวลา</span>
        <span style={{ fontFamily: MONO, fontSize: 20, fontWeight: 500 }}>{hm(T)}</span>
        <div style={{ flex: 1, minWidth: 0, display: 'flex' }}>{slider}</div>
        <NowButton />
      </div>);
  const key = s.edit
    ? <span style={{ fontSize: 12, color: C.muted, lineHeight: 1.6 }}>โหมดแก้ไขผัง: ลากโต๊ะเพื่อย้าย · คลิกโต๊ะเพื่อแก้ชื่อและที่นั่งที่แผงด้านขวา</span>
    : <FloorLegend column={side} />;

  const plan = (
    <div ref={fit.ref} style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ position: 'relative', flex: 'none', width: fit.w, height: fit.h, visibility: fit.w ? 'visible' : 'hidden', background: '#F1F0EC', border: '1px solid #D6D3CC', borderRadius: 6, overflow: 'hidden', userSelect: 'none' }}>
          {doorHidden && <span style={{ position: 'absolute', zIndex: 2, bottom: 0, left: `${(door!.l + door!.w / 2 - view.x) / view.w * 100}%`, transform: 'translateX(-50%)', background: '#FFFFFF', border: '1.5px dashed #8A877F', borderBottom: 0, borderRadius: '8px 8px 0 0', padding: '3px 14px', fontSize: px(11), fontWeight: 600, color: C.ink, whiteSpace: 'nowrap' }}>ทางเข้า ↓</span>}
          <div ref={el => { store.floorEl = el; }}
            style={{ position: 'absolute', left: -view.x / 100 * fullW, top: -view.y / 100 * fullH, width: fullW, height: fullH }}>
            {rooms.map((r, i) => {
              const [bg, border, radius, color, fs, fw] = RS[r.k];
              return (
                <div key={i} style={{ position: 'absolute', left: r.l + '%', top: r.t + '%', width: r.w + '%', height: r.h + '%', background: bg, border, borderRadius: radius, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', fontSize: px(parseFloat(fs)), fontWeight: fw, color, writingMode: r.v ? 'vertical-rl' : 'horizontal-tb', overflow: 'hidden', lineHeight: 1.2 }}>
                  {r.label || ''}
                </div>
              );
            })}
            {floorTables.map(t => {
              const sz = tableSize(t), b = s.edit ? undefined : activeAt(t), nx = !s.edit && !b ? nextAt(t) : undefined;
              const st = b ? STATUS[store.disp(b).k] : null;
              const soon = !!nx && nx.start <= T + 90, later = !!nx && !soon;
              const bg = st ? st.fill : later ? LATER.fill : '#FFFFFF', color = st ? st.ink : C.ink;
              const sel = (selB && store.eff(selB).includes(t.id)) || s.selT === t.id, over = s.dragOver === t.id;
              const border = s.edit ? `1.5px dashed ${ZONE_COLOR[tableZone(t)]}` : !st ? (soon ? `2px solid ${SOON}` : later ? `1.5px solid ${LATER.border}` : `1.5px solid ${C.ink}`) : '1.5px solid transparent';
              const ring = over ? `0 0 0 3px #FFFFFF, 0 0 0 5px ${C.teal}` : sel ? `0 0 0 3px #FFFFFF, 0 0 0 5px ${C.ink}` : st?.ring ? `0 0 0 2px ${st.ring}` : 'none';
              return (
                <div key={t.id} {...store.dropTargetHandlers(t.id, !s.edit)} onPointerDown={e => store.startMove(t, e)}
                  onClick={() => { if (!s.edit) store.setState(isLive && b ? { selB: b.id, selT: null } : { selT: t.id, selB: null }); }}
                  style={{ position: 'absolute', left: t.x + '%', top: t.y + '%', width: sz.w + '%', height: sz.h + '%', transform: `translate(-50%,-50%) rotate(${t.rot}deg)`, cursor: s.edit ? 'move' : 'pointer', touchAction: 'none' }}>
                  {chairSpots(t, k).map((c, i) => (
                    <span key={i} style={{ position: 'absolute', left: c.l, top: c.t, width: c.w, height: c.h, transform: 'translate(-50%,-50%)', borderRadius: 4 * k, background: st ? st.fill : '#FFFFFF', opacity: st ? 0.45 : 1, border: `1px solid ${st ? st.fill : '#8A877F'}` }} />
                  ))}
                  <div style={{ position: 'absolute', inset: 0, background: bg, border, borderRadius: t.shape === 'round' ? '50%' : 8 * k, boxShadow: ring, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'visible' }}>
                    <div style={{ transform: `rotate(${-t.rot}deg)`, display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.15, color, pointerEvents: 'none' }}>
                      <span style={{ fontFamily: MONO, fontSize: px(12), fontWeight: 600 }}>{t.label}</span>
                      <span style={{ fontSize: px(11), fontWeight: 500, whiteSpace: 'nowrap', opacity: 0.9 }}>{s.edit ? ZONE_NAME[tableZone(t)] : b ? `${b.pax}/${t.seats}` : nx ? `→${hm(nx.start)}` : `${t.seats} ที่`}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          </div>
        </div>
  );

  return (
    <div ref={box.ref} style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: side ? 'row' : 'column', gap: GAP }}>
      {!side && topRow && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {floorTabs}{layoutPick}{editBtn}
        </div>
      )}
      {plan}
      {side
        ? <div style={{ width: sideW, flex: 'none', display: 'flex', flexDirection: 'column', gap: GAP, overflow: 'auto' }}>
            {floorTabs}{layoutPick}{editBtn}{timeCtl}
            <div style={card}>{key}</div>
          </div>
        : <>{timeCtl}<div style={{ ...card, flex: 'none' }}>{key}</div></>}
    </div>
  );
}
