import { venueNow } from '../../shared/rules';

export { SLOTS, durDefault, hm, noFor } from '../../shared/rules';
export { addDays as addD } from '../../shared/rules';

export const DOW = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
export const MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

export const d2o = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
export const fmtD = (s: string) => { const o = d2o(s); return `${DOW[o.getUTCDay()]} ${o.getUTCDate()} ${MON[o.getUTCMonth()]}`; };
/** e.g. "อ. 6 ต.ค. 2569" */
export const fmtDLong = (s: string) => `${fmtD(s)} ${d2o(s).getUTCFullYear() + 543}`;
export const fmtDur = (m: number) => (m < 60 ? `${m} น.` : m % 60 ? `${Math.floor(m / 60)} ชม. ${m % 60} น.` : `${m / 60} ชม.`);
export const fmtB = (n: number) => '฿' + n.toLocaleString('en-US');

/** Restaurant-local (Bangkok) date and minutes since midnight. Refreshed by `tickClock`. */
export const clock = venueNow();

/** Updates `clock`; returns true if the minute changed. */
export function tickClock() {
  const c = venueNow();
  const changed = c.today !== clock.today || c.now !== clock.now;
  Object.assign(clock, c);
  return changed;
}
