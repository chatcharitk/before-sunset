import { useEffect, useState, type ReactNode } from 'react';
import type { Booking } from '../types';
import { store, useApp } from '../store';
import { C, MONO } from '../lib/constants';
import { STATUS } from '../lib/status';
import { clock, fmtB, hm } from '../lib/time';
import { live } from '../../shared/rules';
import FloorPlan from './FloorPlan';
import SidePanel from './SidePanel';
import FloorLegend from './FloorLegend';

/** Guests arriving within this many minutes are listed under "arriving soon". */
const SOON_MIN = 120;
/** A table is held this long after the booked time. */
const HOLD = 15;

function useWidth() {
  const [w, setW] = useState(() => window.innerWidth);
  useEffect(() => {
    const on = () => setW(window.innerWidth);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return w;
}

const bigBtn = (bg: string, color = '#FFFFFF') => ({ flex: 'none', minHeight: 44, minWidth: 76, border: 0, borderRadius: 10, padding: '0 12px', fontSize: 13, fontWeight: 600, cursor: 'pointer', background: bg, color } as const);

/** Opens a booking in the detail panel and shows the floor its table is on. */
function openB(b: Booking) {
  const t = store.tablesFor(b.date).find(x => x.id === store.eff(b)[0]);
  store.setState({ selB: b.id, selT: null, ...(t ? { floor: t.floor } : {}) });
}

function Row({ b, sel, children }: { b: Booking; sel: boolean; children: ReactNode }) {
  const e = store.eff(b), seats = store.seats(b), late = clock.now - b.start;
  const fill = STATUS[store.disp(b).k].fill;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#FFFFFF', borderStyle: 'solid', borderWidth: '1px 1px 1px 5px', borderColor: `${sel ? C.ink : C.line} ${sel ? C.ink : C.line} ${sel ? C.ink : C.line} ${fill}`, borderRadius: 12, padding: '10px 10px 10px 12px' }}>
      <button onClick={() => openB(b)} style={{ flex: 1, minWidth: 0, display: 'grid', gap: 3, textAlign: 'left', border: 0, background: 'transparent', padding: 0, cursor: 'pointer', color: C.ink }}>
        <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontFamily: MONO, fontSize: 15, fontWeight: 600 }}>{hm(b.start)}</span>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{b.pax} คน</span>
          {b.status !== 'seated' && late > HOLD && <span style={{ fontSize: 12, color: C.danger, fontWeight: 600 }}>สาย {late} นาที</span>}
          {b.status === 'seated' && <SeatedClock b={b} />}
        </span>
        <span style={{ fontSize: 14, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.name}</span>
        <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 12 }}>
          <span style={{ fontFamily: MONO, color: e.length ? (seats < b.pax ? '#8A6212' : C.muted) : C.danger, fontWeight: e.length ? 400 : 600 }}>{e.length ? store.tnames(b.date, e, ' + ') : 'ยังไม่มีโต๊ะ'}</span>
          {b.status === 'pending' && <span style={{ color: STATUS.pending.chipInk, background: STATUS.pending.chipBg, borderRadius: 4, padding: '0 5px', fontWeight: 600 }}>รอชำระ{b.minSpend ? ' ' + fmtB(b.minSpend) : ''}</span>}
          {b.diets.length > 0 && <span style={{ color: C.danger, fontWeight: 500 }}>⚠ {b.diets.join(', ')}</span>}
          {b.note && <span style={{ color: C.muted }}>📝</span>}
        </span>
      </button>
      {children}
    </div>
  );
}

function SeatedClock({ b }: { b: Booking }) {
  const left = b.start + b.dur - clock.now;
  return <span style={{ fontSize: 12, fontWeight: 600, color: left < 0 ? C.danger : left <= 15 ? '#8A6212' : C.muted }}>{left < 0 ? `เกิน ${-left} นาที` : `เหลือ ${left} นาที`}</span>;
}

function Section({ title, count, color, empty, children }: { title: string; count: number; color: string; empty?: string; children: ReactNode }) {
  return (
    <section style={{ display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ width: 8, height: 8, borderRadius: 4, background: color }} />
        <span style={{ fontSize: 14, fontWeight: 600 }}>{title}</span>
        <span style={{ fontSize: 13, color: C.muted }}>{count}</span>
      </div>
      {count === 0 && empty ? <span style={{ fontSize: 13, color: C.faint, paddingLeft: 16 }}>{empty}</span> : children}
    </section>
  );
}

/** Today's worklist: late guests, arrivals in the next 2 hours, and parties seated now. */
function Worklist() {
  const s = useApp();
  const now = clock.now;
  const today = s.bookings.filter(b => b.date === clock.today);
  const waiting = today.filter(b => live(b) && (b.status === 'confirmed' || b.status === 'pending')).sort((a, b) => a.start - b.start);
  const late = waiting.filter(b => now > b.start + HOLD);
  const soon = waiting.filter(b => now <= b.start + HOLD && b.start <= now + SOON_MIN);
  const later = waiting.filter(b => b.start > now + SOON_MIN);
  const seated = today.filter(b => b.status === 'seated').sort((a, b) => a.start + a.dur - (b.start + b.dur));

  const checkIn = (b: Booking) => (store.eff(b).length ? <button onClick={() => store.setStatus(b, 'seated')} style={bigBtn(STATUS.seated.fill)}>Check in</button>
    : <button onClick={() => openB(b)} style={bigBtn('#FFFFFF', C.danger)}>เลือกโต๊ะ</button>);

  return (
    <div style={{ display: 'grid', gap: 18, alignContent: 'start' }}>
      {late.length > 0 && (
        <Section title="เลยเวลา · ยังไม่มา" count={late.length} color={C.danger}>
          {late.map(b => (
            <Row key={b.id} b={b} sel={s.selB === b.id}>
              <div style={{ display: 'grid', gap: 6 }}>
                {checkIn(b)}
                <button onClick={() => window.confirm(`${b.name} ไม่มาตามนัด? โต๊ะจะว่างทันที`) && store.setStatus(b, 'noshow')} style={bigBtn(C.seg, C.ink)}>ไม่มา</button>
              </div>
            </Row>
          ))}
        </Section>
      )}
      <Section title={`มาถึงใน ${SOON_MIN / 60} ชม.`} count={soon.length} color={C.accent} empty="ไม่มีลูกค้าจองในช่วงนี้">
        {soon.map(b => <Row key={b.id} b={b} sel={s.selB === b.id}>{checkIn(b)}</Row>)}
      </Section>
      <Section title="อยู่ในร้าน" count={seated.length} color={STATUS.seated.fill} empty="ยังไม่มีลูกค้าในร้าน">
        {seated.map(b => <Row key={b.id} b={b} sel={s.selB === b.id}><button onClick={() => store.setStatus(b, 'done')} style={bigBtn(C.ink)}>เช็คบิล</button></Row>)}
      </Section>
      {later.length > 0 && (
        <span style={{ fontSize: 13, color: C.muted, paddingLeft: 16 }}>
          หลังจากนี้อีก {later.length} การจอง · {later.reduce((a, b) => a + b.pax, 0)} คน (ถัดไป {hm(later[0].start)})
        </span>
      )}
      <span style={{ fontSize: 12, color: C.faint, lineHeight: 1.6, paddingLeft: 16 }}>รับ Walk-in: แตะโต๊ะว่างบนผัง</span>
    </div>
  );
}

function Stats() {
  const s = useApp();
  const today = s.bookings.filter(b => b.date === clock.today);
  const inHouse = today.filter(b => b.status === 'seated').reduce((a, b) => a + b.pax, 0);
  const cap = store.capFor(clock.today).total;
  const due = today.filter(b => live(b) && b.status !== 'seated' && b.start <= clock.now + 60).reduce((a, b) => a + b.pax, 0);
  const all = today.filter(live).reduce((a, b) => a + b.pax, 0);
  const item = (k: string, v: ReactNode, color: string = C.ink) => (
    <div style={{ display: 'grid', gap: 2 }}>
      <span style={{ fontSize: 11, color: C.muted }}>{k}</span>
      <span style={{ fontSize: 20, fontWeight: 600, color, lineHeight: 1.1 }}>{v}</span>
    </div>
  );
  return (
    <div style={{ display: 'flex', gap: '10px 24px', flexWrap: 'wrap', alignItems: 'center', padding: '10px 16px', background: '#FFFFFF', borderBottom: `1px solid ${C.line}` }}>
      {item('ในร้านตอนนี้', <>{inHouse}<span style={{ fontSize: 13, color: C.muted, fontWeight: 400 }}> / {cap}</span></>, inHouse >= cap * 0.9 ? C.danger : C.ink)}
      {item('จะมาใน 1 ชม.', `${due} คน`, C.accent)}
      {item('จองทั้งวัน', `${all} คน`)}
    </div>
  );
}

/** Detail panel as an overlay (tablet: side drawer, phone: full-screen sheet). */
function Drawer({ full }: { full: boolean }) {
  const close = () => store.setState({ selB: null, selT: null });
  return (
    <>
      <div onClick={close} style={{ position: 'fixed', inset: 0, background: 'rgba(28,27,25,.28)', zIndex: 20 }} />
      <aside style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: full ? '100%' : 400, maxWidth: '100%', background: '#FFFFFF', zIndex: 21, overflow: 'auto', padding: 18, display: 'flex', flexDirection: 'column', gap: 16, boxShadow: '-8px 0 24px rgba(28,27,25,.15)' }}>
        <SidePanel />
      </aside>
    </>
  );
}

/** Live mode: today at the host stand. Tablet first, works on a phone. */
export default function LiveView() {
  const s = useApp();
  const w = useWidth();
  const [tab, setTab] = useState<'list' | 'floor'>('list');
  const [key, setKey] = useState(false);
  const selected = !!(s.selB || s.selT);
  // Below 1400px the detail panel slides over, so the floor plan gets the whole centre.
  const wide = w >= 1400, phone = w < 760;
  const floor = (
    <main style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', padding: '12px 16px', gap: 10 }}>
      <FloorPlan live />
      {!wide && (
        <div style={{ flex: 'none', background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, padding: key ? '10px 12px' : 0 }}>
          <button onClick={() => setKey(k => !k)} aria-expanded={key} style={{ width: '100%', minHeight: 40, display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: 0, background: 'transparent', padding: key ? '0 0 8px' : '0 12px', fontSize: 13, fontWeight: 600, cursor: 'pointer', color: C.ink }}>
            <span>ความหมายสีโต๊ะ</span><span style={{ color: C.muted }}>{key ? 'ซ่อน ▴' : 'แสดง ▾'}</span>
          </button>
          {key && <FloorLegend at={hm(s.time)} />}
        </div>
      )}
    </main>
  );
  const list = <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: 16, borderRight: phone ? 0 : `1px solid ${C.line}`, background: C.bg }}><Worklist /></div>;

  return (
    <>
      <Stats />
      {phone ? (
        <>
          <div style={{ display: 'flex', gap: 2, background: C.seg, padding: 3, margin: '10px 16px 0', borderRadius: 10 }}>
            {([['list', 'รายการวันนี้'], ['floor', 'ผังโต๊ะ']] as const).map(([k, l]) => (
              <button key={k} onClick={() => setTab(k)} style={{ flex: 1, minHeight: 40, border: 0, borderRadius: 8, fontSize: 14, fontWeight: 500, cursor: 'pointer', background: tab === k ? '#FFFFFF' : 'transparent', color: C.ink }}>{l}</button>
            ))}
          </div>
          <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>{tab === 'list' ? list : floor}</div>
        </>
      ) : (
        <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: wide ? '340px minmax(0,1fr) 360px' : '320px minmax(0,1fr)' }}>
          {list}
          {floor}
          {wide && (
            <aside style={{ borderLeft: `1px solid ${C.line}`, background: '#FFFFFF', overflow: 'auto', padding: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
              {selected ? <SidePanel /> : <>
                <span style={{ fontSize: 13, color: C.muted, lineHeight: 1.7 }}>แตะรายการหรือโต๊ะเพื่อดูรายละเอียด รับชำระ ย้าย/รวมโต๊ะ หรือรับ Walk-in</span>
                <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 14 }}><FloorLegend column at={hm(s.time)} /></div>
              </>}
            </aside>
          )}
        </div>
      )}
      {!wide && selected && <Drawer full={phone} />}
    </>
  );
}
