import { Fragment, useEffect } from 'react';
import NowButton from './NowButton';
import { store, useApp } from '../store';
import { C, LABW, MONO, OPEN, PX } from '../lib/constants';
import { capColor } from '../../shared/rules';
import { ZONES, ZONE_NAME, live, tableZone } from '../../shared/rules';
import { clock, hm } from '../lib/time';
import { LEGEND, STATUS } from '../lib/status';
import Legend from './Legend';

export default function Timeline() {
  const s = useApp();
  const tables = store.tablesFor(s.date);
  const dayLive = s.bookings.filter(b => b.date === s.date && live(b));
  const { curve } = store.dayPeak(s.date);
  const cap = store.capFor(s.date);

  // Row geometry is recorded so a dragged bar can find the row under the pointer.
  const tops: { id: string; top: number; h: number }[] = [];
  let y = 0;
  // Rows grouped by area (Front Row, Back Row, …).
  const floors = ZONES.map(f => {
    const ft = tables.filter(t => tableZone(t) === f);
    y += 30;
    ft.forEach(t => { tops.push({ id: t.id, top: y, h: 34 }); y += 34; });
    return { f, ft };
  });
  store.rowTops = tops;

  // Opening today's timeline scrolls to the current time.
  useEffect(() => { if (s.date === clock.today) store.scrollTimelineToNow(); }, [s.date]);

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px 14px', flexWrap: 'wrap', fontSize: 12, color: C.muted }}>
        <span style={{ fontSize: 13, color: C.ink, fontWeight: 500 }}>ลากการจองไปวางที่แถวโต๊ะ · ลากแถบเพื่อย้าย · ลากขอบขวาเพื่อปรับเวลา</span>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Legend items={LEGEND} />
          <NowButton />
        </div>
      </div>
      <div ref={el => { store.timelineEl = el; }} style={{ flex: 1, minHeight: 0, overflow: 'auto', background: '#FFFFFF', border: `1px solid ${C.line3}`, borderRadius: 16 }}>
        <div style={{ position: 'relative', width: LABW + 720 * PX }}>
          {/* capacity sparkline + hour axis */}
          <div style={{ position: 'sticky', top: 0, zIndex: 4, height: 74, background: '#FFFFFF', borderBottom: `1px solid ${C.line}` }}>
            <div style={{ position: 'sticky', left: 0, zIndex: 5, width: LABW, height: '100%', background: '#FFFFFF', borderRight: `1px solid ${C.line}`, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 10px', gap: 2 }}>
              <span style={{ fontSize: 11, color: C.muted }}>ลูกค้า</span>
              <span style={{ fontSize: 11, color: C.muted }}>ในร้าน</span>
            </div>
            <div style={{ position: 'absolute', left: LABW, right: 0, bottom: 60, borderTop: '1px dashed #D9A08A' }} />
            <span style={{ position: 'absolute', right: 8, bottom: 62, fontSize: 10, color: C.danger }}>สูงสุด {cap.total}</span>
            {curve.map((v, i) => (
              <div key={i} title={`${hm(OPEN + i * 15)} · ${v} คน`}
                style={{ position: 'absolute', bottom: 22, left: LABW + i * 15 * PX + 1, width: 20, height: Math.max(1, Math.min(44, v / cap.total * 38)), background: capColor(v, cap.total), borderRadius: '3px 3px 0 0' }} />
            ))}
            {Array.from({ length: 12 }, (_, i) => (
              <span key={i} style={{ position: 'absolute', bottom: 4, left: LABW + i * 60 * PX, fontFamily: MONO, fontSize: 11, color: C.muted, paddingLeft: 4, borderLeft: `1px solid ${C.line}`, lineHeight: '14px' }}>{hm(OPEN + i * 60)}</span>
            ))}
          </div>

          <div ref={el => { store.rowsEl = el; }} style={{ position: 'relative', backgroundImage: `linear-gradient(90deg,${C.grid} 1px,transparent 1px)`, backgroundSize: '90px 100%', backgroundPosition: `${LABW}px 0` }}>
            {floors.map(({ f, ft }) => (
              <Fragment key={f}>
                <div style={{ height: 30, background: C.bg, borderBottom: `1px solid ${C.line}`, display: 'flex', alignItems: 'center' }}>
                  <span style={{ position: 'sticky', left: 0, padding: '0 10px', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}>{ZONE_NAME[f]} · {ft.reduce((a, t) => a + t.seats, 0)} ที่นั่ง</span>
                </div>
                {ft.map(t => (
                  <div key={t.id} {...store.dropTargetHandlers(t.id)}
                    style={{ position: 'relative', height: 34, borderBottom: `1px solid ${C.grid}`, background: s.dragOver === t.id ? '#E4EFEC' : 'transparent' }}>
                    <div onClick={() => store.setState({ selT: t.id, selB: null })} title="ดูการจองทั้งหมดของโต๊ะนี้"
                      style={{ position: 'sticky', left: 0, zIndex: 2, width: LABW, height: '100%', background: s.selT === t.id && !s.selB ? C.seg : '#FFFFFF', borderRight: `1px solid ${C.line}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 10px', cursor: 'pointer' }}>
                      <span style={{ fontFamily: MONO, fontSize: 12, fontWeight: 500 }}>{t.label}</span>
                      <span style={{ fontSize: 11, color: C.faint }}>{t.seats} ที่</span>
                    </div>
                    {dayLive.filter(b => store.eff(b).includes(t.id)).map(b => {
                      const d = store.disp(b);
                      const dr = s.drag && s.drag.id === b.id ? s.drag : null;
                      const st = STATUS[d.k], bg = st.fill, color = st.ink;
                      const w = b.dur * PX - 2 + (dr && dr.mode === 'resize' ? dr.dm * PX : 0);
                      return (
                        <div key={b.id} onPointerDown={e => store.barDown(b, t.id, 'move', e)}
                          style={{
                            position: 'absolute', top: 4, height: 26, left: LABW + (b.start - OPEN) * PX + 1, width: Math.max(20, w), background: bg, color, borderRadius: 7,
                            boxShadow: st.ring ? `inset 0 0 0 2px ${st.ring}` : b.id === s.selB ? `0 0 0 2px #FFFFFF, 0 0 0 4px ${C.ink}` : 'none',
                            transform: dr && dr.mode === 'move' && dr.rowId === t.id ? `translate(${dr.dm * PX}px,${dr.dy}px)` : 'none', zIndex: dr ? 10 : 1,
                            cursor: 'grab', touchAction: 'none', display: 'flex', alignItems: 'center', gap: 6, padding: '0 12px 0 8px', overflow: 'hidden', userSelect: 'none',
                          }}>
                          <span style={{ fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.name} · {b.pax}</span>
                          <span onPointerDown={e => store.barDown(b, t.id, 'resize', e)}
                            style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 9, cursor: 'ew-resize', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <span style={{ width: 2, height: 12, borderRadius: 1, background: color, opacity: 0.5 }} />
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </Fragment>
            ))}
            {s.date === clock.today && <div style={{ position: 'absolute', top: 0, bottom: 0, left: LABW + (clock.now - OPEN) * PX, width: 2, background: C.danger, zIndex: 1, pointerEvents: 'none' }} />}
          </div>
        </div>
      </div>
    </>
  );
}
