// Booking list groups, in service order. Each booking falls into exactly one group by its display status.
import type { AppState, DispKind } from '../types';
import { STATUS } from './status';

export type PoolGroup = Exclude<AppState['filter'], 'all'>;

export const GROUPS: { key: PoolGroup; label: string; hint: string; kinds: DispKind[]; color: string }[] = [
  { key: 'attention', label: 'ต้องดูแล', hint: 'ยังไม่มีโต๊ะ · ที่นั่งไม่พอ · รอชำระ · มาสาย · เกินเวลา', kinds: ['late', 'over', 'needs', 'partial', 'pending'], color: STATUS.late.fill },
  { key: 'upcoming', label: 'รอลูกค้ามา', hint: 'ยืนยันแล้ว มีโต๊ะ', kinds: ['confirmed'], color: STATUS.confirmed.fill },
  { key: 'seated', label: 'Check in แล้ว', hint: 'ลูกค้าอยู่ที่โต๊ะ', kinds: ['seated'], color: STATUS.seated.fill },
  { key: 'closed', label: 'จบแล้ว', hint: 'เสร็จแล้ว · ยกเลิก · ไม่มาตามนัด', kinds: ['done', 'cancelled', 'noshow'], color: STATUS.done.chipInk },
];

export const groupOf = (k: DispKind): PoolGroup => GROUPS.find(g => g.kinds.includes(k))!.key;

/** Within "ต้องดูแล", the most urgent first. */
export const URGENCY: Partial<Record<DispKind, number>> = { late: 0, over: 1, needs: 2, partial: 3, pending: 4 };
