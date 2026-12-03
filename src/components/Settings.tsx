import { useEffect, useRef, useState } from 'react';
import type { Holiday, MailEvent, SetMenu, Settings as S, Sitting, Zone } from '../types';
import { addD, clock, fmtDLong } from '../lib/time';
import { store, useApp } from '../store';
import { C, MONO } from '../lib/constants';
import { CLOSE, DEFAULT_SETTINGS, GUEST_DAYS, GUEST_MAX_PAX, OPEN, PAY_MIN, ZONES, ZONE_NAME, hm, zoneMax, zoneSeats } from '../../shared/rules';
import { promptpayId } from '../../shared/promptpay';
import { VENUE } from '../../shared/venue';
import { api } from '../api';
import { photoUrl, shrink } from '../lib/image';

const card = { display: 'grid', gap: 12, background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, padding: 22 } as const;
const num = { width: 90, border: `1px solid ${C.line2}`, borderRadius: 8, padding: '7px 8px', fontFamily: MONO, fontSize: 13 } as const;
/** "พรุ่งนี้", "อีก 12 วัน"… */
function inDays(d: string) {
  let n = 0;
  while (addD(clock.today, n) < d && n < 400) n++;
  return n === 0 ? 'วันนี้' : n === 1 ? 'พรุ่งนี้' : n >= 400 ? 'อีกมากกว่า 1 ปี' : `อีก ${n} วัน`;
}
/** Sitting times every 15 min from opening to 00:30. */
const TIMES = (() => { const a: number[] = []; for (let t = OPEN; t <= CLOSE; t += 15) a.push(t); return a; })();
const timeLabel = (t: number) => hm(t) + (t >= 1440 ? ' (หลังเที่ยงคืน)' : '');
const small = { border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 8, padding: '6px 10px', fontSize: 12, cursor: 'pointer' } as const;
const newId = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

/** Photo album of one set menu. Photos are saved as soon as they are uploaded (no need to press save). */
function MenuPhotos({ menuId, name }: { menuId: string; name: string }) {
  const [ids, setIds] = useState<string[] | null>(null);
  const [busy, setBusy] = useState('');
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { api.menuPhotos([menuId]).then(r => setIds(r.photos.map(p => p.id))).catch(() => setIds([])); }, [menuId]);
  const add = async (files: FileList | null) => {
    const list = [...(files || [])].slice(0, Math.max(0, 20 - (ids?.length ?? 0)));
    for (let i = 0; i < list.length; i++) {
      setBusy(`กำลังอัปโหลด ${i + 1}/${list.length}…`);
      try {
        const r = await api.addMenuPhoto(menuId, await shrink(list[i], 1600, 0.85));
        setIds(x => [...(x || []), r.id]);
      } catch (e) { window.alert(`อัปโหลดรูปไม่สำเร็จ: ${(e as Error).message}`); break; }
    }
    setBusy('');
    if (file.current) file.current.value = '';
  };
  const del = async (id: string) => {
    if (!window.confirm('ลบรูปนี้? (ลบทันที)')) return;
    try { await api.deleteMenuPhoto(id); setIds(x => (x || []).filter(y => y !== id)); } catch (e) { window.alert((e as Error).message); }
  };
  if (!ids) return null;
  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
      {ids.map((id, i) => (
        <span key={id} style={{ position: 'relative', width: 64, height: 64, borderRadius: 6, overflow: 'hidden', background: C.bg }}>
          <a href={photoUrl(id)} target="_blank" rel="noreferrer"><img src={photoUrl(id)} alt={`${name} ${i + 1}`} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></a>
          <button onClick={() => void del(id)} aria-label={`ลบรูป ${i + 1}`} style={{ position: 'absolute', top: 2, right: 2, width: 20, height: 20, borderRadius: 10, border: 0, background: 'rgba(16,15,13,.7)', color: '#FFFFFF', fontSize: 11, lineHeight: 1, cursor: 'pointer' }}>✕</button>
        </span>
      ))}
      <input ref={file} type="file" accept="image/*" multiple onChange={e => void add(e.target.files)} style={{ display: 'none' }} />
      {ids.length < 20 && <button onClick={() => file.current?.click()} disabled={!!busy} style={{ ...small, height: 64, minWidth: 64 }}>{busy || '📷 + รูป'}</button>}
      <span style={{ fontSize: 11, color: C.muted }}>{ids.length ? `${ids.length}/20 รูป · ` : ''}บันทึกทันทีที่อัปโหลด</span>
    </div>
  );
}

/** Event set-up on a festival day: sittings, set menus (price per guest, which sittings serve them), seat surcharges and the time guests get to pay. */
function EventSetup({ h, set }: { h: Holiday; set: (p: Partial<Holiday>) => void }) {
  const sittings = h.sittings || [], menus = h.menus || [];
  if (!sittings.length && !menus.length) return (
    <button onClick={() => set({ sittings: [{ start: 1080, end: 1200 }], menus: [], payMin: PAY_MIN })} style={{ ...small, justifySelf: 'start', color: '#6B4A12', borderColor: '#E2C48E', background: '#FBF0DC' }}>
      ★ เปิดจองรอบพิเศษ (รอบ · เซ็ตเมนู · ชำระเต็มจำนวน)
    </button>
  );
  // Moving a sitting's start keeps the set menus attached to it.
  const sit = (i: number, p: Partial<Sitting>) => {
    const old = sittings[i].start, start = p.start;
    set({
      sittings: sittings.map((x, j) => (j === i ? { ...x, ...p } : x)),
      ...(start != null && start !== old ? { menus: menus.map(m => (m.sittings?.includes(old) ? { ...m, sittings: m.sittings.map(t => (t === old ? start : t)) } : m)) } : {}),
    });
  };
  const dropSitting = (i: number) => {
    const old = sittings[i].start;
    set({ sittings: sittings.filter((_, j) => j !== i), menus: menus.map(m => (m.sittings?.includes(old) ? { ...m, sittings: m.sittings.filter(t => t !== old) } : m)) });
  };
  const menu = (i: number, p: Partial<SetMenu>) => set({ menus: menus.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const sel = { ...num, width: 92, fontFamily: MONO };
  return (
    <div style={{ display: 'grid', gap: 12, border: '1px solid #EBD3A6', background: '#FFFBF3', borderRadius: 10, padding: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: '#6B4A12' }}>★ จองรอบพิเศษ</span>
        <button onClick={() => window.confirm('ปิดการจองรอบพิเศษของวันนี้? (รอบและเซ็ตเมนูจะถูกลบ)') && set({ sittings: [], menus: [] })} style={{ ...small, border: 0, background: 'transparent', color: C.danger }}>ปิดการจองรอบพิเศษ</button>
      </div>
      <span style={{ fontSize: 12, color: C.muted, marginTop: -6, lineHeight: 1.5 }}>วันนี้ลูกค้าจองออนไลน์ได้เฉพาะรอบด้านล่าง เลือกเซ็ตเมนูท่านละ 1 เซ็ต แล้วโอนค่าเซ็ตเมนูเต็มจำนวนเข้าบัญชีร้านและแนบสลิป (ถ้าตั้ง PromptPay ด้านล่าง ลูกค้าจะเห็น QR แทนเลขบัญชี) · ลูกค้าต้องยอมรับเงื่อนไข (ยกเลิกไม่ได้ ไม่คืนเงิน) ก่อนส่งการจอง</span>

      <div style={{ display: 'grid', gap: 6 }}>
        <span style={{ fontSize: 12, fontWeight: 600 }}>รอบ</span>
        {sittings.map((x, i) => {
          const bad = x.end - x.start < 30 || x.end - x.start > 360;
          return (
            <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, width: 40 }}>รอบ {i + 1}</span>
              <select value={x.start} onChange={e => sit(i, { start: +e.target.value })} aria-label={`รอบ ${i + 1} เริ่ม`} style={sel}>{TIMES.filter(t => t < 1440).map(t => <option key={t} value={t}>{hm(t)}</option>)}</select>
              <span style={{ fontSize: 12 }}>ถึง</span>
              <select value={x.end} onChange={e => sit(i, { end: +e.target.value })} aria-label={`รอบ ${i + 1} จบ`} style={{ ...sel, width: 168 }}>{TIMES.filter(t => t > x.start).map(t => <option key={t} value={t}>{timeLabel(t)}</option>)}</select>
              <button onClick={() => dropSitting(i)} aria-label={`ลบรอบ ${i + 1}`} style={{ border: 0, background: 'transparent', cursor: 'pointer', color: C.muted }}>✕</button>
              {bad && <span style={{ fontSize: 11, color: C.danger }}>รอบละ 30 นาที – 6 ชั่วโมง</span>}
            </div>
          );
        })}
        <button onClick={() => { const l = sittings.at(-1); const st = Math.min(1380, l ? l.end : 1080); set({ sittings: [...sittings, { start: st, end: Math.min(CLOSE, st + 120) }] }); }} style={{ ...small, justifySelf: 'start' }}>+ เพิ่มรอบ</button>
      </div>

      <div style={{ display: 'grid', gap: 6 }}>
        <span style={{ fontSize: 12, fontWeight: 600 }}>เซ็ตเมนู / คอร์ส · ราคาต่อท่าน (บาท) · ลูกค้าชำระเต็มจำนวนตอนจอง</span>
        {menus.length === 0 && <span style={{ fontSize: 12, color: C.danger }}>เพิ่มอย่างน้อย 1 เซ็ตเมนู ลูกค้าจึงจะจองรอบพิเศษได้</span>}
        {menus.map((m, i) => (
          <div key={m.id} style={{ display: 'grid', gap: 6, background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 8, padding: 8 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 110px 28px', gap: 6, alignItems: 'center' }}>
              <input value={m.name} onChange={e => menu(i, { name: e.target.value })} placeholder="ชื่อเซ็ต เช่น Set A" maxLength={80} aria-label="ชื่อเซ็ต" style={{ ...num, width: '100%', fontFamily: 'inherit', fontWeight: 600, borderColor: m.name.trim() ? C.line2 : C.danger }} />
              <label style={{ display: 'grid', fontSize: 10, color: C.muted }}>ราคา<input type="number" min={0} step={100} value={m.price} onChange={e => menu(i, { price: Math.max(0, Math.round(+e.target.value || 0)) })} style={{ ...num, width: '100%' }} /></label>
              <button onClick={() => set({ menus: menus.filter((_, j) => j !== i) })} aria-label={`ลบ ${m.name}`} style={{ border: 0, background: 'transparent', cursor: 'pointer', color: C.muted }}>✕</button>
            </div>
            <textarea value={m.detail} onChange={e => menu(i, { detail: e.target.value })} placeholder="รายการอาหารในเซ็ต (ลูกค้าเห็น)" maxLength={500} rows={2} aria-label="รายละเอียดเซ็ต"
              style={{ ...num, width: '100%', fontFamily: 'inherit', resize: 'vertical', lineHeight: 1.5 }} />
            {sittings.length > 1 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', fontSize: 12 }}>
                <span style={{ color: C.muted }}>เสิร์ฟรอบ</span>
                {sittings.map((x, k) => {
                  const on = !!m.sittings?.includes(x.start);
                  return <button key={x.start} onClick={() => menu(i, { sittings: on ? (m.sittings || []).filter(t => t !== x.start) : [...(m.sittings || []), x.start] })} aria-pressed={on}
                    style={{ ...small, fontFamily: MONO, background: on ? C.ink : '#FFFFFF', color: on ? '#FFFFFF' : C.ink, borderColor: on ? C.ink : C.line2 }}>รอบ {k + 1} · {hm(x.start)}</button>;
                })}
                <span style={{ color: C.muted }}>{m.sittings?.length ? '' : '(ไม่เลือก = ทุกรอบ)'}</span>
              </div>
            )}
            <MenuPhotos menuId={m.id} name={m.name} />
          </div>
        ))}
        <button onClick={() => set({ menus: [...menus, { id: newId(), name: '', detail: '', price: 0, deposit: 0 }] })} style={{ ...small, justifySelf: 'start' }}>+ เพิ่มเซ็ตเมนู</button>
        {sittings.map((x, k) => !menus.some(m => !m.sittings?.length || m.sittings.includes(x.start)) &&
          <span key={x.start} style={{ fontSize: 12, color: C.danger }}>รอบ {k + 1} ({hm(x.start)}) ยังไม่มีเซ็ตเมนู — ลูกค้าจองรอบนี้ไม่ได้</span>)}
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, cursor: 'pointer' }}>
          <input type="checkbox" checked={!h.hidePhotos} onChange={e => set({ hidePhotos: !e.target.checked })} />
          แสดงรูปเมนูให้ลูกค้าเห็น <span style={{ color: C.muted }}>(ลูกค้ากด "ดูรูปเมนู" เพื่อเปิด / ซ่อนรูปเอง · กดบันทึกด้านล่างเมื่อเปลี่ยน)</span>
        </label>
      </div>

      <div style={{ display: 'grid', gap: 6 }}>
        <span style={{ fontSize: 12, fontWeight: 600 }}>ค่าที่นั่งเพิ่มต่อท่าน (บาท) · บวกกับราคาคอร์ส</span>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {ZONES.map(z => (
            <label key={z} style={{ display: 'grid', fontSize: 11, color: C.muted, gap: 2 }}>{ZONE_NAME[z]}
              <input type="number" min={0} step={100} value={h.surcharge?.[z] ?? 0} onChange={e => set({ surcharge: { ...(h.surcharge || {}), [z]: Math.max(0, Math.round(+e.target.value || 0)) } })} style={{ ...num, width: 110 }} />
            </label>
          ))}
        </div>
        {menus[0] && ZONES.some(z => h.surcharge?.[z]) && <span style={{ fontSize: 11, color: C.muted }}>เช่น {menus[0].name || 'คอร์ส'} ฿{menus[0].price.toLocaleString('en-US')} · {ZONES.filter(z => h.surcharge?.[z]).map(z => `${ZONE_NAME[z]} ฿${(menus[0].price + (h.surcharge?.[z] || 0)).toLocaleString('en-US')}`).join(' · ')} ต่อท่าน</span>}
      </div>

      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12 }}>ลูกค้าต้องชำระเงินภายใน
        <input type="number" min={5} max={10080} value={h.payMin ?? PAY_MIN} onChange={e => set({ payMin: Math.max(5, Math.round(+e.target.value || PAY_MIN)) })} style={{ ...num, width: 70 }} />
        นาที <span style={{ color: C.muted }}>(ไม่ชำระและไม่ส่งสลิป ระบบยกเลิกและปล่อยโต๊ะอัตโนมัติ)</span>
      </label>
    </div>
  );
}

const EVENTS: [MailEvent, string][] = [['created', 'จองใหม่'], ['confirmed', 'ยืนยัน / รับชำระ'], ['changed', 'แก้ไขวันเวลา'], ['cancelled', 'ยกเลิก'], ['other', 'อื่น ๆ (No-show)']];

/** Back office: Minimum Spending prices, festival dates and email notifications. */
export default function Settings() {
  const app = useApp();
  const [s, setS] = useState<S>(() => structuredClone(app.settings ?? DEFAULT_SETTINGS));
  const [day, setDay] = useState('');
  const [dayName, setDayName] = useState('');
  const [showMin, setShowMin] = useState(false);
  const dup = !!day && s.holidays.some(h => h.date === day);
  const addDay = () => {
    if (!day || dup) return;
    setS(x => ({ ...x, holidays: [...x.holidays, { date: day, name: dayName.trim(), detail: '' }].sort((a, b) => a.date.localeCompare(b.date)) }));
    setDay(''); setDayName('');
  };
  const setDayField = (date: string, p: Partial<Holiday>) => setS(x => ({ ...x, holidays: x.holidays.map(h => (h.date === date ? { ...h, ...p } : h)) }));
  const tier = (z: Zone, i: number, k: 'upTo' | 'weekday' | 'holiday', v: number) =>
    setS(x => ({ ...x, pricing: { ...x.pricing, [z]: x.pricing[z].map((t, j) => (j === i ? { ...t, [k]: v } : t)) } }));
  /** Most guests per online booking in an area = the top Minimum Spending step's "up to". */
  const setMax = (z: Zone, v: number) => setS(x => {
    const top = x.pricing[z].reduce((m, t, i, a) => (t.upTo > a[m].upTo ? i : m), 0);
    return { ...x, pricing: { ...x.pricing, [z]: x.pricing[z].map((t, j) => (j === top ? { ...t, upTo: v } : t)) } };
  });
  const daily = app.layouts.daily?.tables || [];
  const email = (p: Partial<S['email']>) => setS(x => ({ ...x, email: { ...x.email, ...p } }));
  const check = (on: boolean, set: () => void, label: string) => (
    <label key={label} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, cursor: 'pointer' }}><input type="checkbox" checked={on} onChange={set} />{label}</label>
  );

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: '28px 24px' }}>
      <div style={{ maxWidth: 820, margin: '0 auto', display: 'grid', gap: 18 }}>
        <span style={{ fontWeight: 600, fontSize: 26 }}>ตั้งค่า</span>
        <div style={card}>
          <span style={{ fontWeight: 600 }}>วันที่เปิดให้ลูกค้าจองออนไลน์</span>
          {([['events', 'เฉพาะวันงานพิเศษ (เช่น ปีใหม่)', 'ลูกค้าจองได้เฉพาะวันที่ตั้ง "จองรอบพิเศษ" ไว้ในวันหยุด / เทศกาลด้านล่าง'],
            ['week', 'เลือกวันในสัปดาห์', 'วันงานพิเศษเปิดจองเสมอ'],
            ['all', 'ทุกวัน', `จองล่วงหน้าได้ ${GUEST_DAYS} วัน`]] as const).map(([m, label, note]) => (
            <label key={m} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13, cursor: 'pointer' }}>
              <input type="radio" name="online-days" checked={s.online.mode === m} onChange={() => setS(x => ({ ...x, online: { ...x.online, mode: m } }))} style={{ marginTop: 3 }} />
              <span style={{ display: 'grid', gap: 2 }}><span style={{ fontWeight: s.online.mode === m ? 600 : 400 }}>{label}</span><span style={{ fontSize: 12, color: C.muted }}>{note}</span></span>
            </label>
          ))}
          {s.online.mode === 'week' && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingLeft: 24 }}>
              {['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'].map((w, i) => {
                const on = s.online.week.includes(i);
                return <button key={w} onClick={() => setS(x => ({ ...x, online: { ...x.online, week: on ? x.online.week.filter(d => d !== i) : [...x.online.week, i].sort() } }))} aria-pressed={on}
                  style={{ ...small, minWidth: 44, fontWeight: 600, background: on ? C.ink : '#FFFFFF', color: on ? '#FFFFFF' : C.ink, borderColor: on ? C.ink : C.line2 }}>{w}</button>;
              })}
              {!s.online.week.length && <span style={{ fontSize: 12, color: C.danger, alignSelf: 'center' }}>ยังไม่ได้เลือกวัน — เปิดจองเฉพาะวันงานพิเศษ</span>}
            </div>
          )}
          {s.online.mode !== 'all' && !s.holidays.some(h => h.date >= clock.today && h.sittings?.length && h.menus?.length) && (s.online.mode === 'events' || !s.online.week.length) &&
            <span style={{ fontSize: 12, color: '#9A6A16' }}>ตอนนี้ยังไม่มีวันงานพิเศษที่ตั้งรอบและเซ็ตเมนูไว้ — ลูกค้าจะยังจองออนไลน์ไม่ได้</span>}
        </div>
        <div style={card}>
          <span style={{ fontWeight: 600 }}>จำนวนลูกค้าสูงสุดต่อการจองออนไลน์ · แต่ละโซน</span>
          <span style={{ fontSize: 12, color: C.muted, lineHeight: 1.6 }}>กลุ่มที่ใหญ่กว่าโต๊ะเดียว ระบบจะต่อโต๊ะที่ว่างอยู่ใกล้กันในโซนเดียวกันให้เอง แต่จะไม่เกินจำนวนที่ตั้งไว้ตรงนี้ (และไม่เกินเพดานลูกค้าในร้าน)</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(130px, auto) 90px 1fr', gap: '8px 12px', alignItems: 'center' }}>
            {ZONES.map(z => {
              const max = zoneMax(s, z), seats = zoneSeats(daily, z);
              return [
                <span key={z + 'n'} style={{ fontSize: 13, fontWeight: 600 }}>{ZONE_NAME[z]}</span>,
                <input key={z + 'i'} type="number" min={1} max={GUEST_MAX_PAX} value={max} onChange={e => setMax(z, Math.max(1, Math.min(GUEST_MAX_PAX, Math.round(+e.target.value || 1))))} style={num} aria-label={`จำนวนสูงสุด ${ZONE_NAME[z]}`} />,
                <span key={z + 'h'} style={{ fontSize: 12, color: seats && max > seats ? C.danger : C.muted }}>
                  ท่าน{seats ? ` · โต๊ะในโซนรวม ${seats} ที่นั่ง (ผังปกติ)${max > seats ? ' — มากกว่าที่นั่งที่มี จะจองได้ไม่ถึงจำนวนนี้' : ''}` : ''}
                </span>,
              ];
            })}
          </div>
        </div>
        {s.online.mode === 'events' && !showMin ? (
          <button onClick={() => setShowMin(true)} style={{ ...small, justifySelf: 'start', color: C.muted }}>ยอดใช้จ่ายขั้นต่ำ (Minimum Spending) ซ่อนไว้ เพราะเปิดจองเฉพาะงานพิเศษ · แสดง</button>
        ) : <div style={card}>
          <span style={{ fontWeight: 600 }}>ยอดใช้จ่ายขั้นต่ำ (Minimum Spending) · บาท</span>
          {ZONES.map(z => (
            <div key={z} style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>{ZONE_NAME[z]}</span>
              <div style={{ display: 'grid', gridTemplateColumns: '110px 110px 110px 40px', gap: 6, fontSize: 12, color: C.muted }}><span>ไม่เกิน (คน)</span><span>วันธรรมดา</span><span>วันหยุด/เทศกาล</span><span /></div>
              {s.pricing[z].map((t, i) => (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: '110px 110px 110px 40px', gap: 6 }}>
                  <input type="number" min={1} value={t.upTo} onChange={e => tier(z, i, 'upTo', +e.target.value)} style={num} />
                  <input type="number" min={0} step={100} value={t.weekday} onChange={e => tier(z, i, 'weekday', +e.target.value)} style={num} />
                  <input type="number" min={0} step={100} value={t.holiday} onChange={e => tier(z, i, 'holiday', +e.target.value)} style={num} />
                  <button onClick={() => setS(x => ({ ...x, pricing: { ...x.pricing, [z]: x.pricing[z].filter((_, j) => j !== i) } }))} style={{ border: 0, background: 'transparent', cursor: 'pointer', color: C.muted }}>✕</button>
                </div>
              ))}
              <button onClick={() => setS(x => { const l = x.pricing[z].at(-1); return { ...x, pricing: { ...x.pricing, [z]: [...x.pricing[z], { upTo: (l?.upTo ?? 0) + 2, weekday: l?.weekday ?? 0, holiday: l?.holiday ?? 0 }] } }; })}
                style={{ justifySelf: 'start', border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 8, padding: '6px 10px', fontSize: 12, cursor: 'pointer' }}>+ เพิ่มขั้น</button>
            </div>
          ))}
          <span style={{ fontSize: 11, color: C.faint }}>จำนวนคนของขั้นสุดท้าย = จำนวนสูงสุดต่อการจองในโซนนั้น (ช่องด้านบน) · ยอด 0 = ไม่มียอดขั้นต่ำ (ยืนยันการจองทันที)</span>
        </div>}

        <div style={card}>
          <div style={{ display: 'grid', gap: 4 }}>
            <span style={{ fontWeight: 600 }}>วันหยุด / เทศกาล / งานพิเศษ</span>
            <span style={{ fontSize: 12, color: C.muted }}>ชื่อจะแสดงบนแถบวันที่ของทีมงาน · วันหยุดใช้ราคาวันหยุด · กด "เปิดจองรอบพิเศษ" เพื่อกำหนดรอบ เซ็ตเมนู และราคา</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '170px minmax(0,1fr) auto', gap: 6 }}>
            <input type="date" value={day} onChange={e => setDay(e.target.value)} aria-label="วันที่" style={{ ...num, width: '100%' }} />
            <input value={dayName} onChange={e => setDayName(e.target.value)} placeholder="ชื่อ เช่น วันขึ้นปีใหม่" maxLength={80} aria-label="ชื่อวันหยุด" style={{ ...num, width: '100%', fontFamily: 'inherit' }}
              onKeyDown={e => { if (e.key === 'Enter') addDay(); }} />
            <button onClick={addDay} disabled={!day} style={{ border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 8, padding: '6px 14px', fontSize: 12, cursor: day ? 'pointer' : 'not-allowed', color: day ? C.ink : C.faint }}>เพิ่ม</button>
          </div>
          {dup && <span style={{ fontSize: 12, color: C.danger, marginTop: -6 }}>มีวันที่นี้อยู่แล้ว — แก้ชื่อในรายการด้านล่างได้เลย</span>}
          {s.holidays.length === 0 && <span style={{ fontSize: 12, color: C.faint }}>ยังไม่มี</span>}
          <div style={{ display: 'grid', gap: 8 }}>
            {s.holidays.map(h => {
              const past = h.date < clock.today;
              return (
                <div key={h.date} style={{ display: 'grid', gridTemplateColumns: '150px minmax(0,1fr) 32px', gap: 10, alignItems: 'start', border: `1px solid ${C.line}`, borderRadius: 12, padding: 12, background: past ? C.bg : '#FFFFFF', opacity: past ? 0.7 : 1 }}>
                  <div style={{ display: 'grid', gap: 2, paddingTop: 6 }}>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{fmtDLong(h.date)}</span>
                    <span style={{ fontSize: 11, color: C.muted }}>{past ? 'ผ่านไปแล้ว' : inDays(h.date)}</span>
                  </div>
                  <div style={{ display: 'grid', gap: 6 }}>
                    <input value={h.name} onChange={e => setDayField(h.date, { name: e.target.value })} placeholder="ชื่อวันหยุด / เทศกาล" maxLength={80} aria-label="ชื่อ"
                      style={{ ...num, width: '100%', fontFamily: 'inherit', fontWeight: 600 }} />
                    <textarea value={h.detail} onChange={e => setDayField(h.date, { detail: e.target.value })} placeholder="รายละเอียด (ลูกค้าเห็นเมื่อเปิดจองรอบพิเศษ) เช่น ดนตรีสด · ชมพลุริมแม่น้ำ" maxLength={500} rows={2} aria-label="รายละเอียด"
                      style={{ ...num, width: '100%', fontFamily: 'inherit', resize: 'vertical', lineHeight: 1.5 }} />
                    {!past && <EventSetup h={h} set={p => setDayField(h.date, p)} />}
                  </div>
                  <button onClick={() => setS(x => ({ ...x, holidays: x.holidays.filter(y => y.date !== h.date) }))} aria-label={`ลบ ${fmtDLong(h.date)}`} title="ลบ"
                    style={{ border: 0, background: 'transparent', cursor: 'pointer', color: C.muted, fontSize: 14, height: 32 }}>✕</button>
                </div>
              );
            })}
          </div>
        </div>

        <div style={card}>
          <div style={{ display: 'grid', gap: 4 }}>
            <span style={{ fontWeight: 600 }}>PromptPay รับชำระงานพิเศษ</span>
            <span style={{ fontSize: 12, color: C.muted }}>ใช้สร้าง QR พร้อมยอดเงินให้ลูกค้าสแกนจ่ายค่าเซ็ตเมนูงานพิเศษ</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '220px minmax(0,1fr)', gap: 8 }}>
            <label style={{ display: 'grid', gap: 4, fontSize: 12, color: C.muted }}>เบอร์ PromptPay / เลขผู้เสียภาษี
              <input value={s.promptpay.id} onChange={e => setS(x => ({ ...x, promptpay: { ...x.promptpay, id: e.target.value } }))} placeholder="08x-xxx-xxxx" inputMode="numeric" maxLength={30}
                style={{ ...num, width: '100%', borderColor: s.promptpay.id && !promptpayId(s.promptpay.id) ? C.danger : C.line2 }} />
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 12, color: C.muted }}>ชื่อบัญชี (ลูกค้าเห็นใต้ QR)
              <input value={s.promptpay.name} onChange={e => setS(x => ({ ...x, promptpay: { ...x.promptpay, name: e.target.value } }))} placeholder="เช่น บจก. บีฟอร์ ซันเซ็ท" maxLength={80} style={{ ...num, width: '100%', fontFamily: 'inherit' }} />
            </label>
          </div>
          {s.promptpay.id && !promptpayId(s.promptpay.id) && <span style={{ fontSize: 12, color: C.danger }}>ใส่เบอร์มือถือ 10 หลัก เลขบัตรประชาชน / เลขผู้เสียภาษี 13 หลัก หรือ e-Wallet 15 หลัก</span>}
          {!s.promptpay.id && s.holidays.some(h => h.sittings?.length) && <span style={{ fontSize: 12, color: '#9A6A16' }}>{`ยังไม่ได้ตั้ง PromptPay — ลูกค้างานพิเศษจะเห็นเลขบัญชี ${VENUE.bank.bank} ${VENUE.bank.no} (${VENUE.bank.account}) ให้โอนแล้วแนบสลิปแทน QR`}</span>}
        </div>

        <div style={card}>
          <span style={{ fontWeight: 600 }}>แจ้งเตือนทางอีเมล</span>
          {check(s.email.enabled, () => email({ enabled: !s.email.enabled }), 'เปิดการส่งอีเมล')}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
            {EVENTS.map(([k, l]) => check(s.email.events[k], () => email({ events: { ...s.email.events, [k]: !s.email.events[k] } }), l))}
          </div>
          <div style={{ display: 'flex', gap: 16 }}>
            {check(s.email.toAdmin, () => email({ toAdmin: !s.email.toAdmin }), 'ส่งถึง Admin')}
            {check(s.email.toGuest, () => email({ toGuest: !s.email.toGuest }), 'ส่งถึงลูกค้า')}
          </div>
          <label style={{ display: 'grid', gap: 6, fontSize: 13, color: C.muted }}>อีเมล Admin (คั่นด้วยจุลภาค)
            <input value={s.email.admins.join(', ')} onChange={e => email({ admins: e.target.value.split(',').map(x => x.trim()).filter(Boolean) })} style={{ ...num, width: '100%', fontFamily: 'inherit' }} />
          </label>
        </div>

        <button onClick={() => void store.saveSettings(s)} disabled={app.busy}
          style={{ justifySelf: 'end', border: 0, borderRadius: 10, padding: '12px 28px', fontSize: 14, fontWeight: 600, cursor: 'pointer', background: C.accent, color: '#FFFFFF' }}>{app.busy ? 'กำลังบันทึก…' : 'บันทึกการตั้งค่า'}</button>
      </div>
    </div>
  );
}
