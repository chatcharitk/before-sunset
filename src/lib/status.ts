// Booking status colours — one meaning per colour, used by every screen:
//   green = confirmed & on track · blue = checked in · amber = needs attention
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
const GREY = { fill: '#E3E1DC', ink: '#6B6862', chipBg: '#EFEEEA', chipInk: '#6B6862' };

export const STATUS: Record<DispKind, StatusStyle> = {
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

/** Free table with a booking arriving soon: white with a green outline. */
export const SOON = GREEN.fill;

export interface LegendItem { label: string; fill: string; border?: string; ring?: string }

/** Legend entries for bars (timeline) and tables (floor plan). */
export const LEGEND: LegendItem[] = [
  { label: 'ยืนยันแล้ว', fill: GREEN.fill },
  { label: 'Check in แล้ว', fill: BLUE.fill },
  { label: 'ต้องรวมโต๊ะ / ที่นั่งไม่พอ', fill: AMBER.fill },
  { label: 'มาสาย', fill: RED.fill },
  { label: 'เกินเวลา', fill: BLUE.fill, ring: RED.fill },
  { label: 'เสร็จแล้ว', fill: GREY.fill },
];
export const FLOOR_LEGEND: LegendItem[] = [
  { label: 'ว่าง', fill: '#FFFFFF', border: '#1C1B19' },
  { label: 'ว่าง · มีจองใน 90 นาที', fill: '#FFFFFF', border: SOON },
  ...LEGEND,
];
