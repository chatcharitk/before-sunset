import type { CSSProperties } from 'react';
import type { AppState, Booking, Channel } from '../types';
import { store, useApp } from '../store';
import { C, CAP, CH, MONO } from '../lib/constants';
import { RD, mk } from '../lib/floor';
import { live } from '../lib/seed';
import { TODAY, fmtB, fmtD, hm } from '../lib/time';

export default function SidePanel() {
  const s = useApp();
  const selB = s.bookings.find(b => b.id === s.selB && b.date === s.date);
  if (s.edit) return <LayoutEditor s={s} />;
  if (selB) return <BookingDetail b={selB} />;
  return <DaySummary s={s} />;
}

function DaySummary({ s }: { s: AppState }) {
  const dayB = s.bookings.filter(b => b.date === s.date);
  const dayLive = dayB.filter(live);
  const { pk, pkAt } = store.dayPeak(s.date);
  const pkColor = pk >= 72 ? C.danger : C.accent;
  const isToday = s.date === TODAY;

  const stats: { k: string; v: string; color: string }[] = [{ k: 'รอจัดโต๊ะ', v: String(dayB.filter(b => live(b) && b.status === 'confirmed' && store.seats(b) < b.pax).length), color: C.danger }];
  if (isToday) {
    stats.push({ k: 'นั่งอยู่ตอนนี้', v: `${dayB.filter(b => b.status === 'seated').reduce((a, b) => a + b.pax, 0)} คน`, color: C.teal });
    stats.push({ k: 'เกินเวลา / มาสาย', v: String(dayB.filter(b => { const k = store.disp(b).k; return k === 'over' || k === 'late'; }).length), color: C.danger });
  }
  stats.push({ k: 'ไม่มาตามนัด', v: String(dayB.filter(b => b.status === 'noshow').length), color: C.ink });
  stats.push({ k: 'ยกเลิก', v: String(dayB.filter(b => b.status === 'cancelled').length), color: C.ink });
  stats.push({ k: 'มัดจำรับแล้ว', v: fmtB(dayLive.reduce((a, b) => a + (b.deposit ? b.deposit.amt : 0), 0)), color: C.ink });
  stats.push({ k: 'ผังโต๊ะ', v: s.layouts[store.layoutId(s.date)].name, color: C.ink });

  const chCount: Partial<Record<Channel, number>> = {};
  dayLive.forEach(b => { chCount[b.channel] = (chCount[b.channel] || 0) + 1; });

  return (
    <>
      <div style={{ display: 'grid', gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 500, color: C.muted }}>ลูกค้าในร้านสูงสุด</span>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
          <span style={{ fontWeight: 600, fontSize: 40, lineHeight: 1 }}>{pk}</span>
          <span style={{ fontSize: 13, color: C.muted }}>/ 80 เวลา {hm(pkAt)}</span>
        </div>
        <div style={{ height: 6, background: C.seg, borderRadius: 3, overflow: 'hidden' }}><div style={{ height: '100%', width: Math.min(100, pk / CAP * 100) + '%', background: pkColor }} /></div>
        <span style={{ fontSize: 12, color: C.muted, lineHeight: 1.6 }}>ตรวจเพดาน 80 คนทุก 15 นาที โต๊ะจึงหมุนเวียนได้หลายรอบต่อวัน</span>
      </div>
      <div style={{ display: 'grid', borderTop: `1px solid ${C.line}` }}>
        {stats.map(st => (
          <div key={st.k} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '10px 0', borderBottom: `1px solid ${C.line}`, fontSize: 13 }}>
            <span style={{ color: C.muted }}>{st.k}</span><span style={{ fontWeight: 500, whiteSpace: 'nowrap', color: st.color }}>{st.v}</span>
          </div>
        ))}
      </div>
      <div style={{ display: 'grid', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 500, color: C.muted }}>แยกตามช่องทาง</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {(Object.keys(chCount) as Channel[]).map(k => (
            <span key={k} style={{ padding: '4px 8px', borderRadius: 4, fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap', background: CH[k].bg, color: CH[k].c }}>{CH[k].l} · {chCount[k]}</span>
          ))}
        </div>
      </div>
    </>
  );
}

type ActionKind = 'primary' | 'dark' | 'outline' | 'danger';
const ACTION_STYLE: Record<ActionKind, CSSProperties> = {
  primary: { background: C.teal, color: '#fff', border: 0 },
  dark: { background: C.ink, color: '#fff', border: 0 },
  outline: { background: '#FFFFFF', color: C.ink, border: `1px solid ${C.line2}` },
  danger: { background: 'transparent', color: C.danger, border: 0 },
};

function BookingDetail({ b }: { b: Booking }) {
  const sel = store.dec(b);
  const A = (label: string, fn: () => void, kind: ActionKind) => ({ label, fn, kind });
  let actions: ReturnType<typeof A>[] = [];
  if (b.status === 'confirmed') {
    actions = [A('จัดให้นั่ง', () => store.setStatus(b, 'seated'), 'primary'), A('ไม่มาตามนัด', () => store.setStatus(b, 'noshow'), 'outline')];
    if (b.tables.length) actions.push(A('นำออกจากโต๊ะ', () => store.updB(b.id, { tables: [] }), 'outline'));
    actions.push(A('ยกเลิกการจอง', () => store.setStatus(b, 'cancelled'), 'danger'));
  } else if (b.status === 'seated') {
    actions = [A('ชำระเงินแล้ว · คืนโต๊ะ', () => store.setStatus(b, 'done'), 'dark'), A('กลับเป็นยืนยัน', () => store.setStatus(b, 'confirmed'), 'outline')];
  } else {
    actions = [A('กู้คืนเป็นยืนยัน', () => store.setStatus(b, 'confirmed'), 'outline')];
  }
  const step = { width: 26, height: 26, borderRadius: 6, border: `1px solid ${C.line2}`, background: '#FFFFFF', cursor: 'pointer' } as const;
  const k = { color: C.muted } as const;

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div style={{ display: 'grid', gap: 4, minWidth: 0 }}>
          <span style={{ fontFamily: MONO, fontSize: 12, color: C.muted }}>{b.no}</span>
          <span style={{ fontWeight: 600, fontSize: 22, lineHeight: 1.2 }}>{b.name}</span>
        </div>
        <button onClick={() => store.setState({ selB: null })} style={{ flex: 'none', border: 0, background: C.seg, borderRadius: 6, width: 28, height: 28, cursor: 'pointer', fontSize: 13 }}>✕</button>
      </div>
      <span style={{ alignSelf: 'flex-start', fontSize: 12, fontWeight: 600, padding: '3px 8px', borderRadius: 4, background: sel.stBg, color: sel.stColor }}>{sel.statusText}</span>
      <div style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0,1fr)', gap: '10px 14px', fontSize: 13, alignItems: 'center' }}>
        <span style={k}>เวลา</span><span>{sel.whenText}</span>
        <span style={k}>ระยะเวลา</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button onClick={() => b.dur > 30 && store.change(b.id, { dur: b.dur - 15 })} style={step}>−</button>
          <span style={{ minWidth: 56, textAlign: 'center' }}>{sel.durText}</span>
          <button onClick={() => store.change(b.id, { dur: b.dur + 15 })} style={step}>+</button>
        </div>
        <span style={k}>จำนวน</span><span>{b.pax} คน</span>
        <span style={k}>ติดต่อ</span><span style={{ fontFamily: MONO, overflowWrap: 'anywhere' }}>{b.phone}</span>
        <span style={k}>ช่องทาง</span><span><span style={{ padding: '2px 7px', borderRadius: 4, fontSize: 12, fontWeight: 500, background: sel.chBg, color: sel.chColor }}>{sel.chLabel}</span></span>
        <span style={k}>โต๊ะ</span><span style={{ fontFamily: MONO }}>{sel.tablesText}</span>
        <span style={k}>มัดจำ</span><span style={{ color: sel.depColor }}>{sel.depText}</span>
      </div>
      {b.note && <div style={{ fontSize: 13, lineHeight: 1.6, background: C.bg, borderRadius: 8, padding: 12 }}>{b.note}</div>}
      <div style={{ display: 'grid', gap: 8 }}>
        {actions.map(a => (
          <button key={a.label} onClick={a.fn} style={{ borderRadius: 8, padding: 10, fontSize: 13, fontWeight: 500, cursor: 'pointer', ...ACTION_STYLE[a.kind] }}>{a.label}</button>
        ))}
      </div>
    </>
  );
}

function LayoutEditor({ s }: { s: AppState }) {
  const editId = store.layoutId(s.date);
  const editingName = s.layouts[editId].name;
  const tables = store.tablesFor(s.date);
  const selT = s.draft ? s.draft.find(t => t.id === s.selT) : undefined;
  const uses = Object.values(s.dayLayout).filter(v => v === editId).length;
  const layoutUses = editId === 'daily' ? 'ทุกวันที่ไม่ได้กำหนดผังพิเศษ' : ` ${uses} วัน`;

  const addTable = (k: '2' | '4' | 'round') => {
    if (!s.draft) return;
    let n = 21; while (s.draft.find(t => t.id === `${s.floor}-T${n}`)) n++;
    const nt = mk('T' + n, s.floor, 62, 40, k === '4' ? 4 : 2, k === 'round' ? RD : {});
    store.setState({ draft: [...s.draft, nt], selT: nt.id });
  };
  const saveLayout = () => {
    store.setState(x => ({ layouts: { ...x.layouts, [editId]: { ...x.layouts[editId], tables: x.draft! } }, edit: false, draft: null, selT: null }));
    store.say(`บันทึก “${editingName}” แล้ว`);
  };
  const saveAsLayout = () => {
    const name = s.newLayoutName.trim();
    if (!name) { store.say('กรุณาตั้งชื่อผังใหม่'); return; }
    const id = 'l' + Date.now();
    store.setState(x => ({ layouts: { ...x.layouts, [id]: { name, tables: x.draft! } }, dayLayout: { ...x.dayLayout, [x.date]: id }, edit: false, draft: null, selT: null, newLayoutName: '' }));
    store.say(`บันทึก “${name}” และใช้กับ ${fmtD(s.date)} แล้ว`);
  };

  const sq = { width: 30, height: 30, borderRadius: 8, border: `1px solid ${C.line2}`, background: '#FFFFFF', cursor: 'pointer', fontSize: 15 } as const;
  const sub = { border: `1px solid ${C.line2}`, borderRadius: 8, padding: 8, fontSize: 12, cursor: 'pointer', background: '#FFFFFF' } as const;

  return (
    <>
      <div style={{ display: 'grid', gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 500, color: C.muted }}>กำลังแก้ไข “{editingName}”</span>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
          <span style={{ fontWeight: 600, fontSize: 40, lineHeight: 1 }}>{tables.reduce((a, t) => a + t.seats, 0)}</span>
          <span style={{ fontSize: 13, color: C.muted }}>ที่นั่งในผัง</span>
        </div>
        <span style={{ fontSize: 12, color: C.muted, lineHeight: 1.6 }}>ใช้กับ{layoutUses} · ที่นั่งเกิน 80 ได้ แต่ระบบรับลูกค้าพร้อมกันไม่เกิน 80 คน</span>
      </div>
      <div style={{ display: 'grid', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 500, color: C.muted }}>เพิ่มโต๊ะในชั้นนี้</span>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
          {([['2', '+ 2 ที่'], ['4', '+ 4 ที่'], ['round', '+ โต๊ะกลม']] as const).map(([k, l]) => (
            <button key={k} onClick={() => addTable(k)} style={{ border: `1px solid ${C.ink}`, borderRadius: 8, padding: '8px 2px', fontSize: 12, cursor: 'pointer', background: 'transparent', color: C.ink }}>{l}</button>
          ))}
        </div>
      </div>
      {selT && (
        <div style={{ display: 'grid', gap: 12, background: C.bg, borderRadius: 12, padding: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span style={{ fontWeight: 600, fontSize: 18 }}>{selT.label}</span><span style={{ fontSize: 12, color: C.muted }}>ลากเพื่อย้าย</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 13 }}>ที่นั่ง</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button onClick={() => selT.seats > 1 && store.updDraft(selT.id, { seats: selT.seats - 1 })} style={sq}>−</button>
              <span style={{ fontFamily: MONO, fontSize: 15, minWidth: 20, textAlign: 'center' }}>{selT.seats}</span>
              <button onClick={() => selT.seats < 16 && store.updDraft(selT.id, { seats: selT.seats + 1 })} style={sq}>+</button>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <button onClick={() => store.updDraft(selT.id, { shape: selT.shape === 'round' ? 'rect' : 'round', rot: 0 })} style={sub}>{selT.shape === 'round' ? 'เปลี่ยนเป็นโต๊ะเหลี่ยม' : 'เปลี่ยนเป็นโต๊ะกลม'}</button>
            <button onClick={() => store.updDraft(selT.id, { chairs: selT.chairs === 'tb' ? 'lr' : 'tb', shape: 'rect' })} style={sub}>หมุนเก้าอี้</button>
          </div>
          <button onClick={() => store.setState(x => ({ draft: x.draft ? x.draft.filter(t => t.id !== selT.id) : x.draft, selT: null }))}
            style={{ border: 0, borderRadius: 8, padding: 6, fontSize: 12, cursor: 'pointer', background: 'transparent', color: C.danger }}>ลบโต๊ะนี้</button>
        </div>
      )}
      <div style={{ display: 'grid', gap: 8, borderTop: `1px solid ${C.line}`, paddingTop: 14 }}>
        <button onClick={saveLayout} style={{ border: 0, borderRadius: 8, padding: 11, fontSize: 13, fontWeight: 600, cursor: 'pointer', background: C.ink, color: '#FFFFFF' }}>บันทึก “{editingName}”</button>
        <div style={{ display: 'flex', gap: 6 }}>
          <input value={s.newLayoutName} onChange={e => store.setState({ newLayoutName: e.target.value })} placeholder="ชื่อผังใหม่"
            style={{ flex: 1, minWidth: 0, border: `1px solid ${C.line2}`, borderRadius: 8, padding: '9px 10px', fontSize: 13 }} />
          <button onClick={saveAsLayout} style={{ flex: 'none', border: `1px solid ${C.ink}`, borderRadius: 8, padding: '0 10px', fontSize: 12, fontWeight: 500, cursor: 'pointer', background: '#FFFFFF' }}>บันทึกเป็นผังใหม่</button>
        </div>
        <button onClick={() => store.setState({ edit: false, draft: null, selT: null })} style={{ border: 0, borderRadius: 8, padding: 6, fontSize: 12, cursor: 'pointer', background: 'transparent', color: C.muted }}>ยกเลิกการแก้ไข</button>
      </div>
    </>
  );
}
