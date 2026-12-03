// Deposit for an event booking: PromptPay QR (or the bank account to transfer to) with the amount, the time left to pay, and the payment slip upload.
// Used on the "booking received" step and from "My bookings".
import { useEffect, useRef, useState, type ReactNode } from 'react';
import QRCode from 'qrcode';
import { api, type PayInfo } from '../api';
import { C, MONO } from '../lib/constants';
import { VENUE } from '../../shared/venue';
import { errText, useLang } from './i18n';
import { shrink } from '../lib/image';

const baht = (n: number) => '฿' + n.toLocaleString('en-US');
const btn = { minHeight: 46, borderRadius: 12, fontSize: 14, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, textDecoration: 'none', width: '100%' } as const;

export default function PayPanel({ no, onExpired, onChanged }: { no: string; onExpired: () => void; onChanged?: () => void }) {
  const [lang, t] = useLang();
  const e = t.ev;
  const [p, setP] = useState<PayInfo | null>(null);
  const [qr, setQr] = useState('');
  const [err, setErr] = useState<{ code?: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const file = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const bank = !!VENUE.bank.no;
  const copy = async () => {
    try { await navigator.clipboard.writeText(VENUE.bank.no.replace(/\D/g, '')); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* no clipboard: the number is on screen */ }
  };

  const load = () => api.payInfo(no).then(setP).catch(x => { if ((x as { status?: number }).status === 401) onExpired(); else setErr(x as Error); });
  useEffect(() => { void load(); }, [no]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!p?.qr) { setQr(''); return; }
    QRCode.toDataURL(p.qr, { width: 480, margin: 2, errorCorrectionLevel: 'M' }).then(setQr).catch(() => setQr(''));
  }, [p?.qr]);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);

  const msLeft = p?.payBy && !p.slip ? new Date(p.payBy).getTime() - now : null;
  // Time ran out while the page was open: ask the server (it releases the booking).
  useEffect(() => { if (msLeft != null && msLeft <= 0 && p?.status === 'pending') void load(); }, [msLeft != null && msLeft <= 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true); setErr(null);
    try {
      const img = await shrink(f).catch(() => { throw { message: e.badImage }; });
      await api.sendSlip(no, img);
      await load();
      onChanged?.();
    } catch (x) {
      if ((x as { status?: number }).status === 401) { onExpired(); return; }
      setErr(x as Error);
    }
    setBusy(false);
    if (file.current) file.current.value = '';
  };

  if (!p) return err ? <div role="alert" style={{ background: '#F6DEDB', color: C.danger, borderRadius: 12, padding: '12px 14px', fontSize: 13 }}>{errText(t, lang, err)}</div> : null;

  const lineBtn = VENUE.line && <a href={VENUE.line} target="_blank" rel="noopener noreferrer" style={{ ...btn, background: '#06C755', color: '#FFFFFF' }}>{t.contactAdmin}</a>;
  const box = (bg: string, ink: string, text: string, extra?: ReactNode) => (
    <div role="status" style={{ display: 'grid', gap: 10, background: bg, color: ink, borderRadius: 14, padding: 16, fontSize: 13, lineHeight: 1.6 }}>{text}{extra}</div>
  );

  if (p.paid || p.status === 'confirmed') return box('#E3EFEA', '#1E5E57', '✓ ' + e.paid);
  if (p.status === 'cancelled') return box('#F6DEDB', C.danger, e.expired, lineBtn);
  if (p.status !== 'pending' || !p.due) return null;

  const left = msLeft != null ? Math.max(0, Math.floor(msLeft / 1000)) : null;
  const byTime = p.payBy ? new Date(p.payBy).toLocaleTimeString(lang === 'th' ? 'th-TH' : lang === 'zh' ? 'zh-CN' : 'en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' }) : '';

  return (
    <div style={{ display: 'grid', gap: 12, background: '#EBE3F4', borderRadius: 14, padding: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontSize: 15, fontWeight: 600 }}>{e.payHead}</span>
        <span style={{ fontFamily: MONO, fontSize: 20, fontWeight: 700 }}>{baht(p.due)}</span>
      </div>
      {p.slip ? box('#FFFFFF', '#1E5E57', '✓ ' + e.slipSent) : left != null && (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, fontWeight: 600, color: left < 300 ? C.danger : '#5B3F86' }}>
          <span>{e.by(byTime)}</span><span style={{ fontFamily: MONO }}>{e.left2(Math.floor(left / 60), left % 60)}</span>
        </div>
      )}
      {p.qr || bank ? (
        <>
          {!p.slip && p.qr && (
            <div style={{ display: 'grid', justifyItems: 'center', gap: 8, background: '#FFFFFF', borderRadius: 12, padding: '14px 12px' }}>
              <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: 0.5, color: '#113566' }}>PromptPay · พร้อมเพย์</span>
              {qr ? <img src={qr} alt={`PromptPay QR ${baht(p.due)}`} style={{ width: 220, height: 220, imageRendering: 'pixelated' }} /> : <span style={{ width: 220, height: 220 }} />}
              <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '2px 12px', fontSize: 13, width: '100%', maxWidth: 260 }}>
                {p.payee && <><span style={{ color: C.muted }}>{e.to}</span><span style={{ fontWeight: 600 }}>{p.payee}</span></>}
                <span style={{ color: C.muted }}>{e.amount}</span><span style={{ fontFamily: MONO, fontWeight: 600 }}>{baht(p.due)}</span>
                <span style={{ color: C.muted }}>{t.rowNo}</span><span style={{ fontFamily: MONO }}>{p.no}</span>
              </div>
            </div>
          )}
          {!p.slip && p.qr && <span style={{ fontSize: 12, color: '#5B3F86', lineHeight: 1.6 }}>{e.scan}</span>}
          {!p.slip && p.qr && qr && <a href={qr} download={`PromptPay-${p.no}.png`} style={{ ...btn, border: `1px solid ${C.line2}`, background: '#FFFFFF', color: C.ink }}>{e.save}</a>}
          {!p.slip && !p.qr && bank && (
            <div style={{ display: 'grid', gap: 10, background: '#FFFFFF', borderRadius: 12, padding: '14px 14px' }}>
              <span style={{ fontSize: 13, fontWeight: 700 }}>{e.transfer}</span>
              <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 12px', fontSize: 13, alignItems: 'center' }}>
                <span style={{ color: C.muted }}>{t.bank}</span><span style={{ fontWeight: 600 }}>{lang === 'th' ? VENUE.bank.bank : VENUE.bank.bankEn}{VENUE.bank.type ? ` · ${VENUE.bank.type}` : ''}</span>
                <span style={{ color: C.muted }}>{t.accName}</span><span style={{ fontWeight: 600 }}>{VENUE.bank.account}</span>
                <span style={{ color: C.muted }}>{t.accNo}</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: MONO, fontWeight: 700, fontSize: 17, letterSpacing: 0.5 }}>{VENUE.bank.no}</span>
                  <button type="button" onClick={() => void copy()} style={{ border: `1px solid ${C.line2}`, background: copied ? '#E3EFEA' : '#FFFFFF', color: copied ? '#1E5E57' : C.ink, borderRadius: 8, padding: '5px 10px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>{copied ? '✓ ' + e.copied : e.copy}</button>
                </span>
                <span style={{ color: C.muted }}>{e.amount}</span><span style={{ fontFamily: MONO, fontWeight: 700, fontSize: 17 }}>{baht(p.due)}</span>
                <span style={{ color: C.muted }}>{t.rowNo}</span><span style={{ fontFamily: MONO }}>{p.no}</span>
              </div>
              <span style={{ fontSize: 12, color: '#5B3F86', lineHeight: 1.6 }}>{e.transferNote}</span>
            </div>
          )}
          <input ref={file} type="file" accept="image/*" onChange={ev => void send(ev.target.files?.[0])} style={{ display: 'none' }} />
          <button type="button" onClick={() => file.current?.click()} disabled={busy}
            style={{ ...btn, border: 0, background: p.slip ? '#FFFFFF' : C.accent, color: p.slip ? C.ink : '#FFFFFF', ...(p.slip ? { border: `1px solid ${C.line2}` } : {}) }}>
            {busy ? e.uploading : p.slip ? e.reupload : '📎 ' + e.upload}
          </button>
        </>
      ) : box('#FBF0DC', '#6B4A12', e.noQr, lineBtn)}
      {err && <div role="alert" style={{ background: '#F6DEDB', color: C.danger, borderRadius: 10, padding: '10px 12px', fontSize: 13 }}>{errText(t, lang, err)}</div>}
    </div>
  );
}
