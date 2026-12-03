// Booking email notifications. Sent through Resend (https://resend.com) when RESEND_API_KEY and MAIL_FROM are set;
// otherwise skipped, so the booking itself never fails because of email.
import type { Booking, MailEvent, Settings } from '../shared/types.js';
import { HALAL_EN, TERMS, VENUE } from '../shared/venue.js';
import { hm, menuText } from '../shared/rules.js';

const SUBJECT: Record<MailEvent, string> = {
  created: 'ได้รับการจองแล้ว · Booking received',
  confirmed: 'ยืนยันการจอง · Booking confirmed',
  changed: 'แก้ไขการจอง · Booking updated',
  cancelled: 'ยกเลิกการจอง · Booking cancelled',
  other: 'อัปเดตการจอง · Booking update',
};

const STATUS_TEXT: Record<Booking['status'], string> = {
  pending: 'สำรองโต๊ะไว้ รอชำระ · Reserved, awaiting payment',
  confirmed: 'ยืนยันแล้ว · Confirmed',
  seated: 'Check in แล้ว · Checked in',
  done: 'เสร็จแล้ว · Completed',
  cancelled: 'ยกเลิก · Cancelled',
  noshow: 'ไม่มาตามนัด · No-show',
};

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const baht = (n: number) => '฿' + n.toLocaleString('en-US');

function html(b: Booking, tablesText: string, forAdmin: boolean) {
  const rows: [string, string][] = [
    ['เลขที่จอง · Booking no.', b.no],
    ['สถานะ · Status', STATUS_TEXT[b.status]],
    ['วันที่ · Date', b.date],
    ['เวลา · Time', `${hm(b.start)}–${hm(b.start + b.dur)}`],
    ['จำนวน · Guests', String(b.pax)],
    ['ชื่อ · Name', b.name],
  ];
  if (tablesText) rows.push(['โต๊ะ · Table', tablesText]);
  if (b.menu) rows.push(['เซ็ตเมนู · Set menus', menuText(b.menu)]);
  if (b.minSpend) rows.push(b.menu ? ['ยอดชำระ · Amount', baht(b.minSpend) + (b.deposit ? ' · ชำระแล้ว / paid' : '')]
    : ['ยอดใช้จ่ายขั้นต่ำ · Minimum Spending', baht(b.minSpend) + (b.deposit ? ' · ชำระแล้ว / paid' : '')]);
  if (forAdmin) rows.push(['ติดต่อ · Contact', `${b.phone}${b.email ? ' · ' + b.email : ''}${b.contactVia ? ' · ' + b.contactVia : ''}`]);
  if (b.diets.length || b.spice) rows.push(['อาหาร · Food', [...b.diets, b.spice].filter(Boolean).join(', ')]);
  if (b.note) rows.push(['หมายเหตุ · Note', b.note]);
  const acc = `${esc(VENUE.bank.bank)} · ${esc(VENUE.bank.account)} · เลขที่บัญชี ${esc(VENUE.bank.no)}`;
  const accEn = `${esc(VENUE.bank.bankEn)}, ${esc(VENUE.bank.account)}, account ${esc(VENUE.bank.no)}`;
  const pay = b.status === 'pending' && b.minSpend && !forAdmin && VENUE.bank.no
    ? b.menu
      ? `<p>กรุณาโอนเงินเต็มจำนวน ${baht(b.minSpend)} มาที่ ${acc} แล้วแนบสลิปในหน้า "การจองของฉัน" ภายในเวลาที่กำหนด · ไม่สามารถยกเลิกและไม่คืนเงิน<br>
       Please transfer the full amount of ${baht(b.minSpend)} to ${accEn}, then attach the slip under "My bookings" in time. Bookings cannot be cancelled; payments are non-refundable.</p>`
      : `<p>กรุณาโอนยอดใช้จ่ายขั้นต่ำ ${baht(b.minSpend)} มาที่ ${acc} แล้วส่งสลิปให้ร้านทาง LINE หรือ WhatsApp<br>
       Please transfer the Minimum Spending of ${baht(b.minSpend)} to ${accEn}, and send the slip via LINE or WhatsApp.</p>` : '';
  return `<div style="font-family:Arial,sans-serif;font-size:14px;color:#1C1B19;max-width:560px">
    <h2 style="margin:0 0 12px">${esc(VENUE.name)}</h2>
    <table style="border-collapse:collapse;width:100%">${rows.map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#6B6862;vertical-align:top">${esc(k)}</td><td style="padding:6px 0">${esc(v)}</td></tr>`).join('')}</table>
    ${pay}
    ${forAdmin ? '' : `<ul style="color:#6B6862;font-size:12px;padding-left:18px">${TERMS.map(t => `<li>${esc(t)}</li>`).join('')}</ul><p style="color:#6B6862;font-size:12px">${esc(HALAL_EN)}</p>`}
    <p style="color:#6B6862;font-size:12px">${esc(VENUE.address)}<br>Tel ${esc(VENUE.phone)} · WhatsApp ${esc(VENUE.whatsapp)} · ${esc(VENUE.maps)}</p>
  </div>`;
}

/** Sends an email through Resend. Returns false when email isn't set up or sending failed. */
export async function sendMail(to: string[], subject: string, body: string): Promise<boolean> {
  try { return await send(to, subject, body); } catch (e) { console.error('email failed', e); return false; }
}

async function send(to: string[], subject: string, body: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY, from = process.env.MAIL_FROM;
  if (!key || !from || !to.length) return false;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from, to, subject, html: body }),
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) console.error('email failed', res.status, await res.text().catch(() => ''));
  return res.ok;
}

/** Sends the notification for `ev` to the admins and/or the guest, as the settings allow. Never throws. */
export async function notify(ev: MailEvent, b: Booking, s: Settings, tablesText = '') {
  const e = s.email;
  if (!e.enabled || !e.events[ev]) return;
  const subject = `${SUBJECT[ev]} · ${b.no}`;
  const jobs: Promise<unknown>[] = [];
  if (e.toAdmin && e.admins.length) jobs.push(send(e.admins, `[Admin] ${subject} · ${b.name} ${b.pax} คน`, html(b, tablesText, true)));
  if (e.toGuest && b.email) jobs.push(send([b.email], subject, html(b, tablesText, false)));
  await Promise.all(jobs.map(j => j.catch(err => console.error('email error', err))));
}

/** Which email a staff change should send, if any. Table moves and seating are floor work, not guest news. */
export function eventFor(before: Booking, after: Booking): MailEvent | null {
  if (before.status !== after.status) {
    if (after.status === 'cancelled') return 'cancelled';
    if (after.status === 'confirmed' && before.status === 'pending') return 'confirmed';
    if (after.status === 'noshow') return 'other';
    return null;
  }
  if (!before.deposit && after.deposit) return 'confirmed';
  if (before.date !== after.date || before.start !== after.start || before.pax !== after.pax || before.dur !== after.dur) return 'changed';
  return null;
}
