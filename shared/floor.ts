import type { Table, Zone } from './types.js';

/** Width / height of the venue drawing (1159×1357); also corrects heights so round tables stay round. */
export const PLAN_RATIO = 1159 / 1357;
/** Floors with bookable tables. Before Sunset is all on one floor, so floor names are hidden everywhere. */
export const FLOORS = [1];
const AR = PLAN_RATIO;

export const mk = (label: string, floor: number, x: number, y: number, seats: number, o?: Partial<Table>): Table =>
  ({ id: floor + '-' + label, label, floor, x, y, seats, shape: 'rect', chairs: 'lr', rot: 0, ...o });
export const RD: Partial<Table> = { shape: 'round' };

/** Single seats: one guest each, can be joined with the next seat in the same row. */
const SEAT = (row: string, solo: boolean, chairs: Table['chairs']): Partial<Table> => ({ min: 1, row, solo, chairs });

// Before Sunset, traced from the venue drawing (percent of the 1159×1357 plan).
// Front Row: round tables for 2–3 (R1 and R3 take 3), at least 2 guests, not joined.
// Back Row: single seats facing the river; S3–S6 are the first choice for guests alone. Seats in a row can be joined.
// Balcony: round tables for 2; the two tables on the same side can be joined.
// Balcony Room: counter seats C1–C3 (guests alone first, can be joined) and C4 for 3, up to 4.
export const DEFAULT_TABLES = (): Table[] => [
  mk('R1', 1, 54.2, 28.9, 3, { ...RD, zone: 'front' }), mk('R2', 1, 67.0, 28.9, 2, { ...RD, zone: 'front' }),
  mk('R3', 1, 78.5, 28.9, 3, { ...RD, zone: 'front' }), mk('R4', 1, 90.9, 28.9, 2, { ...RD, zone: 'front' }),
  mk('S1', 1, 52.5, 47.2, 1, { zone: 'back', ...SEAT('S', false, 'tb') }), mk('S2', 1, 59.9, 47.2, 1, { zone: 'back', ...SEAT('S', false, 'tb') }),
  ...[['S3', 73.9], ['S4', 80.1], ['S5', 86.2], ['S6', 92.4]].map(([l, x]) => mk(l as string, 1, x as number, 40.6, 1, { zone: 'back', ...SEAT('S', true, 'tb') })),
  // Balcony tables join round the 2×2 block: B1–B2 (top), B2–B4 (right), B4–B3 (bottom); all four seat 8.
  mk('B1', 1, 14.8, 37.4, 2, { ...RD, zone: 'balcony', row: 'B', seq: 1 }), mk('B2', 1, 33.4, 37.4, 2, { ...RD, zone: 'balcony', row: 'B', seq: 2 }),
  mk('B3', 1, 19.1, 48.5, 2, { ...RD, zone: 'balcony', row: 'B', seq: 4 }), mk('B4', 1, 38.7, 48.5, 2, { ...RD, zone: 'balcony', row: 'B', seq: 3 }),
  ...[['C1', 61.2], ['C2', 67.4], ['C3', 73.4]].map(([l, y]) => mk(l as string, 1, 40.7, y as number, 1, { zone: 'room', ...SEAT('C', true, 'lr') })),
  mk('C4', 1, 26.6, 68.2, 3, { zone: 'room', chairs: 'tb', max: 4 }),
];
/** Guests in house at once for the everyday layout (all seats). */
export const DEFAULT_TOTAL = 30;

export type RoomKind = 'river' | 'zone' | 'glass' | 'tag' | 'pillar' | 'fix' | 'bar' | 'outline' | 'door';
/** `z`: the area a label names (tapping it on the guest plan picks that area). */
export interface Room { k: RoomKind; l: number; t: number; w: number; h: number; label?: string; v?: 1; z?: Zone }

/** Top of the river band: plans start here (the temple drawing above it is not shown). */
export const PLAN_TOP = 14.2;

export const ROOMS: Record<number, Room[]> = {
  1: [{ k: 'river', l: 3.5, t: 14.7, w: 93, h: 4.8, label: 'แม่น้ำเจ้าพระยา · วิววัดอรุณ' },
    // River Room (front + back rows), Balcony, Balcony Room
    { k: 'zone', l: 47.7, t: 25.1, w: 49.4, h: 21.7 }, { k: 'zone', l: 47.7, t: 46.8, w: 22.6, h: 7.0 },
    { k: 'zone', l: 4.5, t: 34.1, w: 43.2, h: 19.5 }, { k: 'zone', l: 41, t: 25.4, w: 6.7, h: 8.7 },
    { k: 'zone', l: 21.6, t: 53.6, w: 27.6, h: 41.1 },
    { k: 'glass', l: 47.7, t: 24.8, w: 49.4, h: 0.5 },
    { k: 'bar', l: 70.3, t: 44.2, w: 26.8, h: 2.4 }, { k: 'bar', l: 49, t: 51.2, w: 14, h: 2.0 }, { k: 'bar', l: 44.9, t: 60.3, w: 3.9, h: 16.0 },
    { k: 'tag', l: 64, t: 21.9, w: 14, h: 2.3, label: 'Front Row', z: 'front' }, { k: 'tag', l: 52, t: 37.6, w: 14, h: 2.3, label: 'River Room' },
    { k: 'tag', l: 77, t: 47.4, w: 13, h: 2.3, label: 'Back Row', z: 'back' }, { k: 'tag', l: 50, t: 54.6, w: 13, h: 2.3, label: 'Back Row', z: 'back' },
    { k: 'tag', l: 19.5, t: 42.6, w: 13, h: 2.3, label: 'Balcony', z: 'balcony' }, { k: 'tag', l: 26.5, t: 56, w: 17, h: 2.3, label: 'Balcony Room', z: 'room' }],
};

/** What the floor plans draw: only what helps choose an area (river, rooms, window line, seat rails, labels, entrance). */
const PLAN_KINDS: RoomKind[] = ['river', 'zone', 'glass', 'bar', 'tag', 'door'];
export const planRooms = (floor: number) => (ROOMS[floor] || []).filter(r => PLAN_KINDS.includes(r.k));

/** Part of the plan to show, in % of the full plan. */
export interface PlanView { x: number; y: number; w: number; h: number }
export const FULL_VIEW: PlanView = { x: 0, y: PLAN_TOP, w: 100, h: 100 - PLAN_TOP };

/** Box around tables (chairs included) plus `pad` % on each side. */
export function extents(tables: Table[], pad: number) {
  let x0 = 100, x1 = 0, y0 = 100, y1 = 0;
  for (const t of tables) {
    const s = tableSize(t), big = t.rot % 180 ? Math.max(s.w, s.h / AR) : 0;
    const hw = Math.max(s.w, big) / 2 + pad, hh = Math.max(s.h, big * AR) / 2 + pad * AR;
    x0 = Math.min(x0, t.x - hw); x1 = Math.max(x1, t.x + hw); y0 = Math.min(y0, t.y - hh); y1 = Math.max(y1, t.y + hh);
  }
  return { x0: Math.max(0, x0), x1: Math.min(100, x1), y0: Math.max(0, y0), y1: Math.min(100, y1) };
}

/** Crops the plan to the floor's tables, always keeping the river at the top, so tables draw as large as possible. */
export function planView(tables: Table[]): PlanView {
  if (!tables.length) return FULL_VIEW;
  const e = extents(tables, 3);
  return { x: e.x0, y: PLAN_TOP, w: e.x1 - e.x0, h: e.y1 - PLAN_TOP };
}

/** Close-up of one area's tables, shaped `ratio` (width / height on screen) so it fills the same frame. */
export function areaView(tables: Table[], ratio: number): PlanView {
  if (!tables.length) return FULL_VIEW;
  const e = extents(tables, 5);
  let w = e.x1 - e.x0, h = e.y1 - e.y0;
  const cx = (e.x0 + e.x1) / 2, cy = (e.y0 + e.y1) / 2;
  // Grow the short side so the box matches the frame: w * PLAN_RATIO / h = ratio.
  if ((w * PLAN_RATIO) / h < ratio) w = (h * ratio) / PLAN_RATIO; else h = (w * PLAN_RATIO) / ratio;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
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
  if (t.seats === 1) return { w: 4.4, h: 4.4 * AR };
  const k = Math.ceil(t.seats / 2);
  if (t.shape === 'round') { const d = 6.6 + Math.max(0, t.seats - 2) * 1.2; return { w: d, h: d * AR }; }
  if (t.chairs === 'lr') return { w: 6.6, h: (4.2 + 2.6 * k) * AR };
  return { w: Math.max(6.6, 4.2 + 2.6 * k), h: 6.6 * AR };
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
