import type { Channel } from '../types';

export const CAP = 80; // max guests in the restaurant at once
export const OPEN = 660; // 11:00
export const CLOSE = 1380; // 23:00 (timeline end)
export const PX = 1.5; // timeline px per minute
export const LABW = 84; // timeline row-label width
export const LS = 'eatsight-booking-v4';
export const AR = 0.7; // floor plan width/height ratio correction

export const C = {
  ink: '#1C1B19',
  muted: '#6B6862',
  faint: '#8A877F',
  bg: '#F6F5F2',
  surface: '#FFFFFF',
  line: '#ECEAE5',
  line2: '#E2DFD9',
  line3: '#E8E6E1',
  grid: '#F1F0EC',
  seg: '#EFEEEA',
  accent: '#B8471C',
  danger: '#A3322A',
  teal: '#2E5B57',
  disabled: '#C9C5BD',
};

export const MONO = "'Geist Mono',monospace";

export const CH: Record<Channel, { c: string; bg: string; l: string }> = {
  Phone: { c: '#1C1B19', bg: '#ECEAE5', l: 'โทรศัพท์' },
  LINE: { c: '#1F6B3A', bg: '#D6EAD9', l: 'LINE' },
  WhatsApp: { c: '#1E5E57', bg: '#D3E6E2', l: 'WhatsApp' },
  Email: { c: '#3E4C66', bg: '#DDE2EC', l: 'อีเมล' },
  Online: { c: '#9A3A15', bg: '#F3DCCD', l: 'ออนไลน์' },
  'Walk-in': { c: '#6B4E16', bg: '#EFE3C6', l: 'วอล์กอิน' },
};

/** Segmented-control colours. */
export const seg = (a: boolean) => ({ background: a ? C.ink : 'transparent', color: a ? '#FFFFFF' : C.ink });
/** Pill/chip colours. */
export const chip = (a: boolean) => ({ borderColor: a ? C.ink : C.line2, background: a ? C.ink : '#FFFFFF', color: a ? '#FFFFFF' : C.ink });
