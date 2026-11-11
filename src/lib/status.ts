// Booking status colours — one meaning per colour, used by every screen:
//   green = confirmed & on track · violet = reserved, awaiting payment · blue = checked in · amber = needs attention
//   red = problem (late / no-show / overstaying) · grey = finished or cancelled
import type { DispKind } from '../types';

export interface StatusStyle {
  /** Bar / table fill and the text on it. */
  fill: string; ink: string;
  /** Small chip / label text in lists and panels. */
  chipBg: string; chipInk: string;
  /** Extra outline for checked-in parties running over. */
  ring?: string;
}

const GREEN = { fill: '#2F7D4A', ink: '#FFFFFF', chipBg: '#DCEFE2', chipInk: '#1F6B3A' };
const BLUE = { fill: '#2F5E9E', ink: '#FFFFFF', chipBg: '#DCE6F4', chipInk: '#24497A' };
const AMBER = { fill: '#E8B04B', ink: '#1C1B19', chipBg: '#F7EACB', chipInk: '#8A6212' };
const RED = { fill: '#B3261E', ink: '#FFFFFF', chipBg: '#F6DEDB', chipInk: '#A3322A' };
const VIOLET = { fill: '#7A5BA6', ink: '#FFFFFF', chipBg: '#EBE3F4', chipInk: '#5B3F80' };
const GREY = { fill: '#E3E1DC', ink: '#6B6862', chipBg: '#EFEEEA', chipInk: '#6B6862' };

export const STATUS: Record<DispKind, StatusStyle> = {
  pending: VIOLET,
  confirmed: GREEN,
  needs: AMBER,
  partial: AMBER,
  late: RED,
  seated: BLUE,
  over: { ...BLUE, chipBg: RED.chipBg, chipInk: RED.chipInk, ring: RED.fill },
  done: GREY,
  cancelled: GREY,
  noshow: RED,
};

/** Free table with a booking arriving within 90 minutes: white with a green outline. */
export const SOON = GREEN.fill;
/** Free now, booked later today: light tint with the booking's colour as outline. */
export const LATER = { fill: '#EEF4EF', border: '#9CC3A8' };

export interface LegendItem { label: string; fill: string; border?: string; ring?: string }

/** Legend entries for bars (timeline) and tables (floor plan). */
export const LEGEND: LegendItem[] = [
  { label: 'สำรองโต๊ะ · รอชำระ', fill: VIOLET.fill },
  { label: 'ยืนยันแล้ว', fill: GREEN.fill },
  { label: 'Check in แล้ว', fill: BLUE.fill },
  { label: 'ต้องรวมโต๊ะ / ที่นั่งไม่พอ', fill: AMBER.fill },
  { label: 'มาสาย', fill: RED.fill },
  { label: 'เกินเวลา', fill: BLUE.fill, ring: RED.fill },
  { label: 'เสร็จแล้ว', fill: GREY.fill },
];
/** Floor-plan key: each sample looks like a table and shows the text the table shows. */
export interface FloorKey { label: string; fill: string; ink: string; border: string; ring?: string; sample: string }
export const FLOOR_FREE: FloorKey[] = [
  { label: 'ว่าง', fill: '#FFFFFF', ink: '#1C1B19', border: '1.5px solid #1C1B19', sample: '4 ที่' },
  { label: 'ว่าง · มีลูกค้าจองจะมาภายใน 90 นาที', fill: '#FFFFFF', ink: '#1C1B19', border: `2px solid ${SOON}`, sample: '→19:30' },
  { label: 'ว่างตอนนี้ · มีจองช่วงหลังของวัน', fill: LATER.fill, ink: '#1C1B19', border: `1.5px solid ${LATER.border}`, sample: '→21:00' },
];
export const FLOOR_BUSY: FloorKey[] = [
  { label: 'สำรองโต๊ะ · รอชำระยอดขั้นต่ำ', fill: VIOLET.fill, ink: VIOLET.ink, border: '1.5px solid transparent', sample: '2/4' },
  { label: 'ยืนยันแล้ว · รอลูกค้ามาถึง', fill: GREEN.fill, ink: GREEN.ink, border: '1.5px solid transparent', sample: '2/4' },
  { label: 'Check in แล้ว · ลูกค้านั่งอยู่', fill: BLUE.fill, ink: BLUE.ink, border: '1.5px solid transparent', sample: '2/4' },
  { label: 'นั่งเกินเวลาที่จอง', fill: BLUE.fill, ink: BLUE.ink, border: '1.5px solid transparent', ring: RED.fill, sample: '2/4' },
  { label: 'ลูกค้ามาสาย (เกิน 15 นาที)', fill: RED.fill, ink: RED.ink, border: '1.5px solid transparent', sample: '2/4' },
  { label: 'ที่นั่งไม่พอ · ต้องรวมโต๊ะ', fill: AMBER.fill, ink: AMBER.ink, border: '1.5px solid transparent', sample: '6/4' },
];
