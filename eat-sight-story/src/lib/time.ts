import { CONFIG } from '../config';

export const DOW = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
export const MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

export const d2o = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
export const addD = (s: string, n: number) => { const o = d2o(s); o.setUTCDate(o.getUTCDate() + n); return o.toISOString().slice(0, 10); };
export const fmtD = (s: string) => { const o = d2o(s); return `${DOW[o.getUTCDay()]} ${o.getUTCDate()} ${MON[o.getUTCMonth()]}`; };
export const fmtDM = (s: string) => { const o = d2o(s); return `${o.getUTCDate()} ${MON[o.getUTCMonth()]}`; };
export const beYear = (s: string) => d2o(s).getUTCFullYear() + 543;
export const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const toM = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const durDefault = (p: number) => (p <= 2 ? 90 : p <= 4 ? 120 : 150);
export const fmtDur = (m: number) => (m % 60 ? `${Math.floor(m / 60)} ชม. ${m % 60} น.` : `${m / 60} ชม.`);
export const fmtB = (n: number) => '฿' + n.toLocaleString('en-US');
export const noFor = (date: string, i: number) => `ES-${date.slice(2).replace(/-/g, '')}-${String(i).padStart(3, '0')}`;

/** Bookable arrival slots: 11:00–21:30 every 30 min. */
export const SLOTS = (() => { const a: number[] = []; for (let t = 660; t <= 1290; t += 30) a.push(t); return a; })();

function clock() {
  if (CONFIG.clock === 'live') {
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { today, now: d.getHours() * 60 + d.getMinutes() };
  }
  return { today: '2026-10-03', now: 1120 };
}
const CLK = clock();
export const TODAY = CLK.today;
export const NOW = CLK.now;
