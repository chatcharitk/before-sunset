// LINE message from the restaurant's Official Account when staff confirm an event booking's payment.
// Sent through the Messaging API (push) when LINE_MESSAGING_TOKEN is set; otherwise skipped. Each message uses one of the
// OA's monthly messages, so only paid event bookings get one. It also puts the guest at the top of the OA chat list.
import type { Booking, Settings, Table } from '../shared/types.js';
import { VENUE } from '../shared/venue.js';
import { eventOn, hm, menuText, ZONE_NAME } from '../shared/rules.js';

const baht = (n: number) => '฿' + n.toLocaleString('en-US');

/** True when this staff change records the payment of an event booking: the moment the guest gets the LINE message. */
export const paidNow = (before: Booking, after: Booking) => !!after.menu && !before.deposit && !!after.deposit && after.status !== 'cancelled';

/** The message: booking no, date, time, guests, area, set menus and the amount paid (Thai and English). */
export function confirmText(b: Booking, s: Settings, tables: Table[] = []) {
  const d = new Date(b.date + 'T12:00:00+07:00');
  const th = d.toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' });
  const en = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' });
  const ev = eventOn(s, b.date);
  const paid = b.deposit?.amt ?? b.minSpend ?? 0;
  // The area, not table numbers: guests know the area they picked, and staff may still move tables.
  const zone = tables.find(t => b.tables.includes(t.id))?.zone;
  return [
    `✅ ยืนยันการจอง · Booking confirmed`,
    `เลขที่ ${b.no}`,
    '',
    ...(ev ? [ev.name] : []),
    `📅 ${th} · ${en}`,
    `🕕 ${hm(b.start)} · ${b.pax} ท่าน / guests`,
    ...(zone ? [`📍 ${ZONE_NAME[zone]}`] : []),
    ...(b.menu ? [`★ ${menuText(b.menu)}`] : []),
    `💳 ได้รับชำระ ${baht(paid)} แล้ว · Paid`,
    '',
    `ขอบคุณค่ะ แล้วพบกันที่ ${VENUE.name} 🌅`,
    `Thank you, see you at ${VENUE.name}.`,
  ].join('\n');
}

/** Pushes `text` to a LINE user. Returns false when LINE messaging isn't set up or sending failed. Never throws. */
export async function pushLine(to: string, text: string): Promise<boolean> {
  const token = process.env.LINE_MESSAGING_TOKEN;
  if (!token) {
    if (!process.env.VERCEL && process.env.LINE_MOCK === 'on') { console.log(`[LINE push mock] to ${to}\n${text}`); return true; }
    return false;
  }
  try {
    const res = await fetch('https://api.line.me/v2/bot/message/push', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ to, messages: [{ type: 'text', text: text.slice(0, 5000) }] }),
      signal: AbortSignal.timeout(5000),
    });
    // 400 is usual when the guest isn't a friend of the OA (or blocked it): nothing to do.
    if (!res.ok) console.error('LINE push failed', res.status, await res.text().catch(() => ''));
    return res.ok;
  } catch (e) { console.error('LINE push error', e); return false; }
}
