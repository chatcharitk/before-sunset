import type { Table } from './types.js';

/** Floor plan width/height ratio correction (plan is 1488×2125). */
const AR = 0.7;

export const mk = (label: string, floor: number, x: number, y: number, seats: number, o?: Partial<Table>): Table =>
  ({ id: floor + '-' + label, label, floor, x, y, seats, shape: 'rect', chairs: 'lr', rot: 0, ...o });
export const RD: Partial<Table> = { shape: 'round' };

export const F1OUT = () => [mk('T7', 1, 20.2, 7.2, 4), mk('T6', 1, 19.8, 17.4, 2, RD), mk('T5', 1, 50.1, 5.6, 2), mk('T4', 1, 50.1, 12.4, 2), mk('T3', 1, 50.1, 19.1, 2), mk('T1', 1, 88.6, 7.2, 4), mk('T2', 1, 88.6, 16.9, 4)];
export const MID = (f: number) => [mk('T13', f, 38.8, 30, 2, RD), mk('T14', f, 38.7, 38.8, 2, RD), mk('T15', f, 38.6, 47.8, 2, RD)];
const LEFT = (f: number) => [mk('T8', f, 9.6, 29, 4), mk('T9', f, 9.6, 37.2, 4), mk('T10', f, 9.4, 44.6, 2), mk('T11', f, 9.4, 51.2, 2), mk('T12', f, 9.4, 58.6, 4)];
const RIGHT = (f: number) => [mk('T16', f, 88.4, 28.5, 4), mk('T17', f, 88.4, 35.5, 2), mk('T18', f, 88.1, 42.6, 4), mk('T19', f, 87.8, 49.6, 2), mk('T20', f, 87.8, 56.7, 4)];
export const IN = (f: number) => [...LEFT(f), ...MID(f), ...RIGHT(f)];
export const F2BAL = () => [mk('T1', 2, 19.9, 8, 2, RD), mk('T2', 2, 78.2, 8.6, 2, RD)];

/** The everyday layout, inserted by the database migration. */
export const DEFAULT_TABLES = (): Table[] => [...F1OUT(), ...IN(1), ...F2BAL(), ...IN(2)];

export type RoomKind = 'river' | 'zone' | 'glass' | 'tag' | 'pillar' | 'fix' | 'bar' | 'outline' | 'door';
export interface Room { k: RoomKind; l: number; t: number; w: number; h: number; label?: string; v?: 1 }

const P = (cx: number, cy: number): Room => ({ k: 'pillar', l: cx - 2.6, t: cy - 1.8, w: 5.2, h: 3.6, label: 'เสา' });

// Floor plans traced from the venue drawings (percent coordinates, 1488×2125 aspect).
export const ROOMS: Record<number, Room[]> = {
  1: [{ k: 'river', l: 0, t: 0, w: 100, h: 2.3, label: 'แม่น้ำเจ้าพระยา' }, { k: 'zone', l: 0, t: 24.4, w: 100, h: 75.6 },
    { k: 'glass', l: 0, t: 24.1, w: 52.6, h: 0.6 }, { k: 'glass', l: 71.2, t: 24.1, w: 28.8, h: 0.6 },
    { k: 'tag', l: 59.7, t: 14.8, w: 17, h: 2.2, label: 'โซนกลางแจ้ง' }, { k: 'tag', l: 59.7, t: 25.6, w: 17, h: 2.4, label: 'โซนในร่ม' },
    P(48.8, 26.7), P(49.1, 53.3), P(48.3, 73.6),
    { k: 'fix', l: 44.2, t: 60.5, w: 8.7, h: 10.7, label: 'จุดอาหาร' }, { k: 'fix', l: 88.2, t: 60.5, w: 11.8, h: 5.7, label: 'แคชเชียร์' },
    { k: 'bar', l: 85.1, t: 70, w: 5.5, h: 24.4, label: 'Counter Bar', v: 1 }, { k: 'fix', l: 90.6, t: 90.8, w: 9.4, h: 9.2, label: '' },
    { k: 'fix', l: 0.7, t: 67.3, w: 14.3, h: 8.5, label: 'ห้องน้ำ' }, { k: 'fix', l: 1.3, t: 88.8, w: 13.8, h: 11.2, label: 'บันได ↑ ชั้น 2' },
    { k: 'fix', l: 22, t: 81.8, w: 19.5, h: 2.7, label: '' }, { k: 'fix', l: 36.3, t: 84.5, w: 5.1, h: 14.3, label: 'เคาน์เตอร์หน้า', v: 1 },
    { k: 'door', l: 47.6, t: 93.6, w: 32, h: 6.4, label: 'ทางเข้า' }],
  2: [{ k: 'river', l: 0, t: 0, w: 100, h: 2.3, label: 'แม่น้ำเจ้าพระยา' }, { k: 'zone', l: 0, t: 15.8, w: 100, h: 84.2 },
    { k: 'glass', l: 0, t: 15.3, w: 44.8, h: 0.6 }, { k: 'glass', l: 58.2, t: 15.3, w: 41.8, h: 0.6 },
    { k: 'tag', l: 43, t: 4.6, w: 15.6, h: 2.6, label: 'ระเบียง' }, { k: 'tag', l: 59.7, t: 17, w: 17, h: 2.4, label: 'โซนในร่ม' },
    P(60.8, 27.3), P(60.1, 50.6),
    { k: 'fix', l: 55.9, t: 35.5, w: 8.7, h: 10.8, label: 'จุดอาหาร' }, { k: 'fix', l: 88.2, t: 60.5, w: 11.8, h: 5.7, label: 'แคชเชียร์' },
    { k: 'bar', l: 85.1, t: 70, w: 5.5, h: 24.4, label: 'Counter Bar', v: 1 },
    { k: 'outline', l: 0, t: 67.5, w: 41.5, h: 32.5 }, { k: 'fix', l: 0.5, t: 84.5, w: 15.8, h: 13.9, label: 'บันได ↓ ชั้น 1' }, { k: 'fix', l: 28.1, t: 81.4, w: 11.8, h: 13.9, label: 'ห้องน้ำ' },
    { k: 'fix', l: 42.5, t: 88.9, w: 9.8, h: 10.6, label: '' }],
};

/** What the floor plans draw: only what helps choose a table (river, zones, glass line, zone labels, entrance). */
const PLAN_KINDS: RoomKind[] = ['river', 'zone', 'glass', 'tag', 'door'];
export const planRooms = (floor: number) => (ROOMS[floor] || []).filter(r => PLAN_KINDS.includes(r.k));

/** Part of the plan to show, in % of the full plan. */
export interface PlanView { x: number; y: number; w: number; h: number }
export const FULL_VIEW: PlanView = { x: 0, y: 0, w: 100, h: 100 };
/** Plan width / height of the full drawing. */
export const PLAN_RATIO = 1488 / 2125;

/** Crops the plan to the floor's tables (chairs included), always keeping the river at the top, so tables draw as large as possible. */
export function planView(tables: Table[]): PlanView {
  if (!tables.length) return FULL_VIEW;
  let x0 = 100, x1 = 0, y1 = 0;
  for (const t of tables) {
    const s = tableSize(t), big = t.rot % 180 ? Math.max(s.w, s.h / AR) : 0;
    // Chairs reach about 2.2% (sideways) / 1.6% (up-down) beyond the table edge.
    const hw = Math.max(s.w, big) / 2 + 2.6, hh = Math.max(s.h, big * AR) / 2 + 2;
    x0 = Math.min(x0, t.x - hw); x1 = Math.max(x1, t.x + hw); y1 = Math.max(y1, t.y + hh);
  }
  x0 = Math.max(0, x0); x1 = Math.min(100, x1); y1 = Math.min(100, y1);
  return { x: x0, y: 0, w: x1 - x0, h: y1 };
}
/** Width / height of a view on screen. */
export const viewRatio = (v: PlanView) => (v.w * PLAN_RATIO) / v.h;

// [background, border, radius, color, fontSize, fontWeight]
export const RS: Record<RoomKind, [string, string, string, string, string, number]> = {
  river: ['#D7E8E5', 'none', '0', '#2E5B57', '10px', 500],
  zone: ['#F1F0EC', 'none', '0', '#6B6862', '11px', 400],
  glass: ['#9DB5B1', 'none', '2px', '#fff', '0', 400],
  tag: ['#FFFFFF', '1px solid #BDB9B1', '4px', '#1C1B19', '11px', 600],
  pillar: ['#FFFFFF', '1.5px solid #8A877F', '50%', '#6B6862', '10px', 500],
  fix: ['#E3E1DC', 'none', '6px', '#6B6862', '10px', 500],
  bar: ['#EFD9A6', '1px solid #D6B56E', '6px', '#6B4E16', '11px', 600],
  outline: ['transparent', '1.5px solid #BDB9B1', '0', '#6B6862', '10px', 400],
  door: ['transparent', '1.5px dashed #8A877F', '8px 8px 0 0', '#1C1B19', '11px', 600],
};

/** Table footprint in % of the floor plan. */
export function tableSize(t: Table) {
  const k = Math.ceil(t.seats / 2);
  if (t.shape === 'round') { const d = 7.6 + Math.max(0, t.seats - 2) * 1.4; return { w: d, h: d * AR }; }
  if (t.chairs === 'lr') return { w: 7.6, h: (4.7 + 3 * k) * AR };
  return { w: Math.max(7.6, 4.7 + 3 * k), h: 7.6 * AR };
}

export interface Chair { l: string; t: string; w: string; h: string }

/** Chair positions around a table, relative to the table box. `k` scales chair size/offset (1 = 640px-wide plan). */
export function chairSpots(t: Table, k = 1): Chair[] {
  const n = t.seats, o: Chair[] = [], px = (v: number) => `${+(v * k).toFixed(2)}px`;
  const off = 8 * k;
  if (t.shape === 'round') {
    for (let i = 0; i < n; i++) {
      const a = Math.PI + i * 2 * Math.PI / n, c = Math.cos(a), s = Math.sin(a);
      o.push({ l: `calc(${50 + 50 * c}% + ${off * c}px)`, t: `calc(${50 + 50 * s}% + ${off * s}px)`, w: px(12), h: px(12) });
    }
    return o;
  }
  const half = Math.ceil(n / 2), m = n - half;
  if (t.chairs === 'lr') {
    for (let i = 0; i < half; i++) o.push({ l: `-${off}px`, t: `${(i + 0.5) / half * 100}%`, w: px(10), h: px(14) });
    for (let i = 0; i < m; i++) o.push({ l: `calc(100% + ${off}px)`, t: `${(i + 0.5) / m * 100}%`, w: px(10), h: px(14) });
    return o;
  }
  for (let i = 0; i < half; i++) o.push({ l: `${(i + 0.5) / half * 100}%`, t: `-${off}px`, w: px(14), h: px(10) });
  for (let i = 0; i < m; i++) o.push({ l: `${(i + 0.5) / m * 100}%`, t: `calc(100% + ${off}px)`, w: px(14), h: px(10) });
  return o;
}
