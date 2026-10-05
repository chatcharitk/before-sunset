// Request body validation for the API (zod).
import { z } from 'zod';
import { CLOSE, GUEST_MAX_PAX, OPEN, SLOTS } from './rules.js';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'invalid date');
const minutes = z.number().int().min(OPEN).max(CLOSE);
const text = (max: number) => z.string().trim().max(max);

export const channel = z.enum(['Phone', 'LINE', 'WhatsApp', 'Email', 'Online', 'Walk-in']);
export const status = z.enum(['confirmed', 'seated', 'done', 'cancelled', 'noshow']);

export const loginBody = z.object({ password: z.string().min(1).max(200) });

/** Staff-entered booking (phone, LINE, walk-in…). */
export const staffBookingBody = z.object({
  date,
  name: text(80).min(1),
  pax: z.number().int().min(1).max(40),
  start: minutes,
  dur: z.number().int().min(30).max(600).multipleOf(15),
  channel: channel.exclude(['Online']),
  phone: text(60),
  note: text(500),
});

export const bookingPatch = z.object({
  start: minutes.optional(),
  dur: z.number().int().min(30).max(600).multipleOf(15).optional(),
  tables: z.array(z.string().max(40)).max(8).optional(),
  status: status.optional(),
}).refine(p => Object.keys(p).length > 0, 'empty patch');

/** Public online booking from the guest page. */
export const guestBookingBody = z.object({
  date,
  time: z.number().int().refine(t => SLOTS.includes(t), 'invalid time'),
  pax: z.number().int().min(1).max(GUEST_MAX_PAX),
  first: text(60).min(1),
  last: text(60),
  cc: z.string().regex(/^\+\d{1,4}$/),
  phone: z.string().trim().regex(/^[\d\s-]{6,20}$/, 'invalid phone'),
  email: z.union([z.literal(''), z.string().trim().email().max(120)]),
  contact: z.enum(['LINE', 'WhatsApp', 'อีเมล', 'SMS']),
  zone: text(60),
  occasion: text(60),
  diets: z.array(text(40)).max(10),
  note: text(500),
  agree: z.literal(true),
  website: z.string().max(0).optional(), // honeypot: must stay empty
});

export const tableSchema = z.object({
  id: z.string().min(1).max(40),
  label: z.string().min(1).max(12),
  floor: z.union([z.literal(1), z.literal(2)]),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  seats: z.number().int().min(1).max(16),
  shape: z.enum(['rect', 'round']),
  chairs: z.enum(['lr', 'tb']),
  rot: z.number().min(-360).max(360),
});
export const tablesBody = z.object({ tables: z.array(tableSchema).max(200) });
export const newLayoutBody = z.object({ name: text(60).min(1), tables: z.array(tableSchema).max(200), date: date.optional() });
export const dayLayoutBody = z.object({ layoutId: z.string().min(1).max(40) });

export type GuestBookingBody = z.infer<typeof guestBookingBody>;
export type StaffBookingBody = z.infer<typeof staffBookingBody>;
