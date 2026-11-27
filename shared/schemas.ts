// Request body validation for the API (zod).
import { z } from 'zod';
import { CLOSE, GUEST_MAX_PAX, GUEST_SLOTS, MAX_DUR, OPEN } from './rules.js';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'invalid date');
const minutes = z.number().int().min(OPEN).max(CLOSE);
const text = (max: number) => z.string().trim().max(max);

export const channel = z.enum(['Phone', 'LINE', 'WhatsApp', 'Email', 'Online', 'Walk-in']);
export const status = z.enum(['pending', 'confirmed', 'seated', 'done', 'cancelled', 'noshow']);
const email = z.union([z.literal(''), z.string().trim().email().max(120)]);
const tableIds = z.array(z.string().max(40)).max(8);
const amount = z.number().int().min(0).max(1_000_000);
const diets = z.array(text(40)).max(10);

export const loginBody = z.object({ password: z.string().min(1).max(200) });

/** Staff-entered booking (phone, LINE, walk-in…). */
export const staffBookingBody = z.object({
  date,
  name: text(80).min(1),
  pax: z.number().int().min(1).max(40),
  start: minutes,
  dur: z.number().int().min(30).max(MAX_DUR).multipleOf(15),
  channel: channel.exclude(['Online']),
  phone: text(60),
  note: text(500),
  email: email.optional(),
  /** 'pending' = table reserved until the Minimum Spending is paid; 'seated' = walk-in seated now. */
  status: z.enum(['pending', 'confirmed', 'seated']).optional(),
  tables: tableIds.optional(),
  minSpend: amount.nullable().optional(),
});

export const bookingPatch = z.object({
  start: minutes.optional(),
  dur: z.number().int().min(30).max(MAX_DUR).multipleOf(15).optional(),
  tables: tableIds.optional(),
  status: status.optional(),
  // Booking details (staff edit)
  date: date.optional(),
  name: text(80).min(1).optional(),
  pax: z.number().int().min(1).max(40).optional(),
  phone: text(60).optional(),
  note: text(500).optional(),
  channel: channel.optional(),
  email: email.optional(),
  minSpend: amount.nullable().optional(),
  /** Minimum Spending received (null = clear). */
  deposit: z.object({ amt: amount, method: text(40).min(1) }).nullable().optional(),
  diets: diets.optional(),
  spice: text(40).nullable().optional(),
  /** Staff confirmed seating back-to-back without the table-reset buffer. */
  allowTight: z.boolean().optional(),
}).refine(p => Object.keys(p).some(k => k !== 'allowTight'), 'empty patch');

/** Public online booking from the guest page. */
export const guestBookingBody = z.object({
  date,
  time: z.number().int().refine(t => GUEST_SLOTS.includes(t), 'invalid time'),
  pax: z.number().int().min(1).max(GUEST_MAX_PAX),
  zone: z.enum(['front', 'back', 'balcony', 'room']),
  first: text(60).min(1),
  last: text(60),
  cc: z.string().regex(/^\+\d{1,4}$/),
  phone: z.string().trim().regex(/^[\d\s-]{6,20}$/, 'invalid phone'),
  email,
  contact: z.enum(['LINE', 'WhatsApp', 'Email', 'Facebook']),
  occasion: text(60),
  diets,
  spice: text(40),
  note: text(500),
  agree: z.literal(true),
  website: z.string().max(0).optional(), // honeypot: must stay empty
});

export const tableSchema = z.object({
  id: z.string().min(1).max(40),
  label: z.string().trim().min(1).max(12),
  floor: z.union([z.literal(1), z.literal(2)]),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  seats: z.number().int().min(1).max(16),
  shape: z.enum(['rect', 'round']),
  chairs: z.enum(['lr', 'tb']),
  rot: z.number().min(-360).max(360),
  zone: z.enum(['front', 'back', 'balcony', 'room']).optional(),
  min: z.number().int().min(1).max(16).optional(),
  max: z.number().int().min(1).max(20).optional(),
  row: z.string().trim().max(20).optional(),
  seq: z.number().int().min(0).max(99).optional(),
  solo: z.boolean().optional(),
});
/** Table ids unique; labels unique per floor. */
const tableList = z.array(tableSchema).max(200).superRefine((ts, ctx) => {
  const ids = new Set<string>(), labels = new Set<string>();
  for (const t of ts) {
    const key = `${t.floor}:${t.label.trim().toLowerCase()}`;
    if (ids.has(t.id)) ctx.addIssue({ code: 'custom', message: `ซ้ำ: ${t.id}` });
    if (labels.has(key)) ctx.addIssue({ code: 'custom', message: `ชื่อโต๊ะ ${t.label} ซ้ำในชั้น ${t.floor}` });
    ids.add(t.id); labels.add(key);
  }
});
export const capacitySchema = z.object({
  total: z.number().int().min(1).max(2000),
  floors: z.record(z.string().regex(/^[12]$/), z.number().int().min(0).max(2000)),
});
export const layoutUpdateBody = z.object({ name: text(60).min(1), tables: tableList, capacity: capacitySchema });
export const newLayoutBody = z.object({ name: text(60).min(1), tables: tableList, capacity: capacitySchema, date: date.optional() });
export const dayLayoutBody = z.object({ layoutId: z.string().min(1).max(40) });

export type GuestBookingBody = z.infer<typeof guestBookingBody>;
export type StaffBookingBody = z.infer<typeof staffBookingBody>;

const tier = z.object({ upTo: z.number().int().min(1).max(40), weekday: amount, holiday: amount });
const tiers = z.array(tier).min(1).max(10).refine(ts => new Set(ts.map(t => t.upTo)).size === ts.length, 'จำนวนคนซ้ำกัน');
export const settingsBody = z.object({
  pricing: z.object({ front: tiers, back: tiers, balcony: tiers, room: tiers }),
  holidays: z.array(z.object({ date, name: z.string().trim().max(80), detail: z.string().trim().max(500) })).max(400)
    .refine(hs => new Set(hs.map(h => h.date)).size === hs.length, 'วันที่ซ้ำกัน'),
  email: z.object({
    enabled: z.boolean(),
    events: z.object({ created: z.boolean(), confirmed: z.boolean(), changed: z.boolean(), cancelled: z.boolean(), other: z.boolean() }),
    toAdmin: z.boolean(),
    toGuest: z.boolean(),
    admins: z.array(z.string().trim().email().max(120)).max(10),
  }),
});
