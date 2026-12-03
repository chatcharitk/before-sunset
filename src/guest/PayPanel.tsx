// Payment for an event booking, as two steps: 1) transfer (PromptPay QR or the bank account) 2) send the payment slip. Shows the amount and the time left.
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

  // Numbered step: what to do first (transfer), then second (send the slip).
  const step = (n: number, title: string, body: ReactNode) => (
    <div style={{ display: 'grid', gap: 10, background: '#FFFFFF', borderRadius: 12, padding: 14 }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700 }}>
        <span style={{ width: 22, height: 22, borderRadius: 11, background: '#5B3F86', color: '#FFFFFF', fontSize: 12, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{n}</span>{title}
      </span>
      {body}
    </div>
  );
  const rows = (list: [string, ReactNode][]) => (
    <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 12px', fontSize: 13, alignItems: 'center' }}>
      {list.map(([k, v]) => [<span key={k + 'k'} style={{ color: C.muted }}>{k}</span>, <span key={k + 'v'} style={{ fontWeight: 600 }}>{v}</span>])}
    </div>
  );
  const helpLink = VENUE.line && (
    <a href={VENUE.line} target="_blank" rel="noopener noreferrer" style={{ justifySelf: 'center', fontSize: 12, color: C.muted, textDecoration: 'underline', textUnderlineOffset: 3 }}>{e.help}</a>
  );
  const fileInput = <input ref={file} type="file" accept="image/*" onChange={ev => void send(ev.target.files?.[0])} style={{ display: 'none' }} />;

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'grid', gap: 12, background: '#EBE3F4', borderRadius: 14, padding: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, padding: '2px 2px 0' }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>{e.amount}</span>
          <span style={{ fontFamily: MONO, fontSize: 22, fontWeight: 700 }}>{baht(p.due)}</span>
        </div>
        {!p.slip && left != null && (
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, fontWeight: 600, color: left < 300 ? C.danger : '#5B3F86', padding: '0 2px' }}>
            <span>{e.by(byTime)}</span><span style={{ fontFamily: MONO }}>{e.left2(Math.floor(left / 60), left % 60)}</span>
          </div>
        )}
        {p.slip ? (
          <>
            {box('#FFFFFF', '#1E5E57', '✓ ' + e.slipSent)}
            {fileInput}
            <button type="button" onClick={() => file.current?.click()} disabled={busy} style={{ ...btn, border: `1px solid ${C.line2}`, background: '#FFFFFF', color: C.ink }}>{busy ? e.uploading : e.reupload}</button>
          </>
        ) : p.qr || bank ? (
          <>
            {p.qr ? step(1, e.step1Qr, (
              <div style={{ display: 'grid', justifyItems: 'center', gap: 8 }}>
                {qr ? <img src={qr} alt={`PromptPay QR ${baht(p.due)}`} style={{ width: 220, height: 220, imageRendering: 'pixelated' }} /> : <span style={{ width: 220, height: 220 }} />}
                {rows([...(p.payee ? [[e.to, p.payee]] as [string, ReactNode][] : []), [e.amount, baht(p.due)]])}
                <span style={{ fontSize: 12, color: '#5B3F86', lineHeight: 1.6, textAlign: 'center' }}>{e.scan}</span>
                {qr && <a href={qr} download={`PromptPay-${p.no}.png`} style={{ ...btn, minHeight: 40, border: `1px solid ${C.line2}`, background: '#FFFFFF', color: C.ink }}>{e.save}</a>}
              </div>
            )) : step(1, e.step1, rows([
              [t.bank, (lang === 'th' ? VENUE.bank.bank : VENUE.bank.bankEn) + (VENUE.bank.type ? ` · ${VENUE.bank.type}` : '')],
              [t.accName, VENUE.bank.account],
              [t.accNo, (
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: MONO, fontWeight: 700, fontSize: 17, letterSpacing: 0.5 }}>{VENUE.bank.no}</span>
                  <button type="button" onClick={() => void copy()} style={{ border: `1px solid ${C.line2}`, background: copied ? '#E3EFEA' : '#FFFFFF', color: copied ? '#1E5E57' : C.ink, borderRadius: 8, padding: '5px 10px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>{copied ? '✓ ' + e.copied : e.copy}</button>
                </span>
              )],
              [e.amount, <span style={{ fontFamily: MONO, fontWeight: 700, fontSize: 17 }}>{baht(p.due)}</span>],
            ]))}
            {step(2, e.step2, (
              <>
                <span style={{ fontSize: 12, color: C.muted, lineHeight: 1.6 }}>{e.step2Note}</span>
                {fileInput}
                <button type="button" onClick={() => file.current?.click()} disabled={busy} style={{ ...btn, border: 0, background: C.accent, color: '#FFFFFF' }}>
                  {busy ? e.uploading : '📎 ' + e.upload}
                </button>
              </>
            ))}
          </>
        ) : box('#FBF0DC', '#6B4A12', e.noQr, lineBtn)}
        {err && <div role="alert" style={{ background: '#F6DEDB', color: C.danger, borderRadius: 10, padding: '10px 12px', fontSize: 13 }}>{errText(t, lang, err)}</div>}
      </div>
      {helpLink}
    </div>
  );
}
