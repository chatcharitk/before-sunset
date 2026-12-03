// PromptPay QR payload (Thai QR Payment, EMVCo). Any Thai banking app scans it and fills in the receiver and the amount.

const field = (tag: string, value: string) => tag + String(value.length).padStart(2, '0') + value;

/** CRC-16/CCITT-FALSE (poly 0x1021, start 0xFFFF), as 4 upper-case hex digits. */
export function crc16(s: string) {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Digits of a PromptPay ID, or null if it is not a mobile number (10 digits), national / tax ID (13) or e-wallet ID (15). */
export function promptpayId(raw: string) {
  const d = raw.replace(/\D/g, '');
  return d.length === 10 && d.startsWith('0') ? d : d.length === 13 || d.length === 15 ? d : null;
}

/** Payload for a PromptPay QR that pays `amount` baht to `id`. */
export function promptpayPayload(id: string, amount: number) {
  const d = promptpayId(id);
  if (!d) throw new Error('invalid PromptPay ID');
  // Mobile numbers go in as 0066 + the number without its leading 0.
  const target = d.length === 10 ? field('01', '0066' + d.slice(1)) : d.length === 13 ? field('02', d) : field('03', d);
  const body = field('00', '01') + field('01', '12') + field('29', field('00', 'A000000677010111') + target)
    + field('58', 'TH') + field('53', '764') + field('54', amount.toFixed(2)) + '6304';
  return body + crc16(body);
}
