import type { Booking, Channel, Deposit, FormState, GuestState, Layout, Status, Table } from '../types';
import { CAP } from './constants';
import { F1OUT, F2BAL, IN, MID, mk } from './floor';
import { TODAY, addD, d2o, durDefault, noFor, toM } from './time';

const NAMES = ['คุณสมชาย', 'คุณพิมพ์ชนก', 'คุณอาทิตย์', 'คุณกันยา', 'คุณธนวัฒน์', 'คุณบุษบา', 'คุณชัยวัฒน์', 'คุณดวงใจ', 'คุณเอกชัย', 'คุณจินตนา', 'คุณกิตติศักดิ์', 'คุณละไม', 'คุณมนตรี', 'คุณอรทัย', 'คุณปัญญา', 'คุณรัตนา', 'Anna Schmidt', 'Tom Becker', 'Hiro Sato', 'Mei Lin', 'Lucas Martin', 'Isabella Rossi', 'Noah Wilson', 'Chloe Bernard', 'Daniel Park', 'Sara Johansson', 'Ahmed Hassan', 'Grace Lee', 'Mateo García', 'Hannah Müller', 'Priya Nair', 'Oliver Brown'];

function rng(seed: number) {
  let a = seed;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

/** Bookings that occupy a table / count toward capacity. */
export const live = (b: Pick<Booking, 'status'>) => b.status === 'confirmed' || b.status === 'seated' || b.status === 'done';

type Draft = Omit<Booking, 'id' | 'no' | 'date'>;

function finalize(list: Draft[], date: string): Booking[] {
  return list.sort((a, b) => a.start - b.start).map((b, i) => { const no = noFor(date, i + 1); return { ...b, date, id: no, no }; });
}

function todaySeed(): Draft[] {
  const T = (name: string, pax: number, ch: Channel, t: string, dur: number, status: Status, tables?: string[], note?: string, phone?: string | null, deposit?: Deposit): Draft =>
    ({ name, pax, channel: ch, start: toM(t), dur, status, tables: tables || [], note: note || '', phone: phone || '08' + (pax * 7 % 10) + ' 4' + pax + '2 ' + (1000 + pax * 373), deposit: deposit || null });
  return [T('คุณมาลี', 4, 'Phone', '12:00', 90, 'done', ['2-T8']), T('David Kim', 2, 'WhatsApp', '12:30', 75, 'done', ['1-T5'], '', '+82 10 5555 0101'), T('ลูกค้าวอล์กอิน', 3, 'Walk-in', '13:00', 60, 'done', ['1-T7'], '', '—'),
    T('Ravi Mehta', 2, 'Email', '16:30', 120, 'seated', ['2-T10'], '', 'ravi.m@mail.com'), T('Emma & Liam Hart', 2, 'Online', '17:30', 120, 'seated', ['1-T3'], 'ขอโต๊ะวิวแม่น้ำถ้าเป็นไปได้', '+44 7700 900123'),
    T('คุณอนันต์ พ.', 6, 'Phone', '18:00', 150, 'seated', ['1-T1', '1-T2'], 'วันเกิด — เสิร์ฟเค้ก 19:30'), T('Lena Fischer', 2, 'Online', '18:00', 90, 'seated', ['2-T17'], '', '+49 151 2345678'),
    T('คุณศิริพร ท.', 4, 'LINE', '18:30', 120, 'confirmed', [], '', 'line: siri.t'), T('Olivia Grant', 2, 'Online', '18:30', 120, 'confirmed', [], 'ฉลองครบรอบ ขอโต๊ะริมกระจก', '+61 412 555 019', { amt: 600, method: 'บัตร' }),
    T('James Whitfield', 2, 'Email', '19:00', 90, 'confirmed', ['1-T4'], '', 'james.w@mail.com'), T('คุณณัฐยา', 2, 'LINE', '19:00', 90, 'confirmed', ['2-T11'], '', 'line: nattaya88'),
    T('Mark Evans', 4, 'Email', '19:00', 120, 'cancelled', [], 'ลูกค้ายกเลิก — เที่ยวบินล่าช้า', 'mark.e@mail.com'), T('คุณวิภา ส.', 5, 'LINE', '19:00', 150, 'confirmed', [], 'มังสวิรัติ 1 ท่าน', 'line: wipa.s'),
    T('Tanaka Yuki', 3, 'WhatsApp', '19:30', 120, 'confirmed', [], 'ไม่ทานหอย', '+81 90 1234 5678'), T('คุณประเสริฐ และทีม', 8, 'Phone', '19:30', 180, 'confirmed', ['1-T8', '1-T9'], 'เลี้ยงบริษัท เซ็ตเมนู B', null, { amt: 2400, method: 'โอนเงิน' }),
    T('คุณสมศักดิ์', 2, 'Phone', '20:00', 90, 'confirmed', ['2-T17']), T('Marie Dubois', 2, 'Online', '20:00', 90, 'confirmed', [], '', '+33 6 12 34 56 78', { amt: 600, method: 'พร้อมเพย์' }),
    T('Chen Wei', 4, 'WhatsApp', '20:30', 120, 'confirmed', [], '', '+86 138 0013 8000'), T('Sophie Laurent', 2, 'Email', '21:00', 90, 'confirmed', [], 'อาจมาช้า', 'sophie.l@mail.fr')];
}

/** Demo data: ±14 days of bookings around today, plus two layouts. */
export function buildSeed(): { layouts: Record<string, Layout>; dayLayout: Record<string, string>; bookings: Booking[] } {
  const layouts: Record<string, Layout> = {
    daily: { name: 'ปกติ', tables: [...F1OUT(), ...IN(1), ...F2BAL(), ...IN(2)] },
    party: { name: 'งานเลี้ยง · โต๊ะยาว', tables: [...F1OUT(), ...IN(1), ...F2BAL(), mk('LONG-A', 2, 9.6, 44, 16), ...MID(2), mk('LONG-B', 2, 88, 42.6, 16)] },
  };
  const dayLayout: Record<string, string> = { [addD(TODAY, 7)]: 'party' };
  const bookings: Booking[] = [];
  const clash = (l: Draft[], tid: string, s: number, e: number) => l.some(b => live(b) && b.tables.includes(tid) && b.start < e + 15 && s < b.start + b.dur + 15);
  const pk = (l: Draft[], s: number, e: number) => { let m = 0; for (let t = s; t < e; t += 15) { let v = 0; l.forEach(b => { if (live(b) && b.start <= t && t < b.start + b.dur) v += b.pax; }); m = Math.max(m, v); } return m; };
  const fit = (l: Draft[], tables: Table[], pax: number, s: number, e: number) => {
    const free = tables.filter(t => !clash(l, t.id, s, e)).sort((a, b) => a.seats - b.seats);
    const one = free.find(t => t.seats >= pax); if (one) return [one.id];
    for (let i = 0; i < free.length; i++) for (let j = i + 1; j < free.length; j++) if (free[i].floor === free[j].floor && free[i].seats + free[j].seats >= pax) return [free[i].id, free[j].id];
    return [];
  };
  for (let off = -14; off <= 14; off++) {
    if (off === 0) continue;
    const date = addD(TODAY, off), r = rng(7919 * (off + 100)), dw = d2o(date).getUTCDay(), wk = dw === 5 || dw === 6 || dw === 0;
    const tables = layouts[dayLayout[date] || 'daily'].tables;
    const n = off < 0 ? (wk ? 26 : 16) + Math.floor(r() * 5) : Math.max(1, Math.round((wk ? 20 : 12) * (1 - off / 17)));
    const day: Draft[] = [];
    for (let i = 0; i < n * 3 && day.length < n; i++) {
      const pax = [2, 2, 2, 2, 3, 4, 4, 4, 5, 6, 2, 8][Math.floor(r() * 12)];
      const start = r() < 0.35 ? 660 + Math.floor(r() * 7) * 30 : 1050 + Math.floor(r() * 8) * 30;
      let dur = durDefault(pax); if (off < 0) dur += [-30, 0, 0, 15, 30][Math.floor(r() * 5)];
      if (pk(day, start, start + dur) + pax > CAP) continue;
      const chs: Channel[] = off < 0 ? ['Phone', 'LINE', 'LINE', 'LINE', 'WhatsApp', 'Online', 'Online', 'Email', 'Walk-in'] : ['Phone', 'LINE', 'LINE', 'LINE', 'WhatsApp', 'Online', 'Online', 'Email'];
      const ch = chs[Math.floor(r() * chs.length)], name = NAMES[Math.floor(r() * NAMES.length)];
      let status: Status = 'confirmed';
      if (off < 0) { const x = r(); status = x < 0.07 ? 'noshow' : x < 0.11 ? 'cancelled' : 'done'; }
      const ph = name.startsWith('คุณ') ? `08${Math.floor(r() * 10)} ${100 + Math.floor(r() * 900)} ${1000 + Math.floor(r() * 9000)}` : `+44 7700 ${100000 + Math.floor(r() * 900000)}`;
      const b: Draft = { name, pax, start, dur, channel: ch, phone: ch === 'Walk-in' ? '—' : ph, note: '', tables: [], status, deposit: (ch === 'Online' && r() < 0.7) ? { amt: 300 * pax, method: r() < 0.6 ? 'พร้อมเพย์' : 'บัตร' } : null };
      if ((off < 0 && status === 'done') || (off > 0 && off <= 2 && r() < 0.45)) b.tables = fit(day, tables, pax, start, start + dur);
      day.push(b);
    }
    bookings.push(...finalize(day, date));
  }
  bookings.push(...finalize(todaySeed(), TODAY));
  return { layouts, dayLayout, bookings };
}

export const blankForm = (): FormState => ({ channel: 'Phone', name: '', phone: '', pax: 2, date: TODAY, time: 1170, dur: null, note: '' });
export const blankG = (): GuestState => ({ step: 1, pax: 2, date: TODAY, time: null, zone: 'ไม่ระบุ', occasion: 'ไม่มี', first: '', last: '', cc: '+66', phone: '', email: '', contact: 'LINE', diets: [], note: '', agree: false, pay: 'promptpay', slip: false, cnum: '', cexp: '', ccvc: '', paying: false, no: '' });
