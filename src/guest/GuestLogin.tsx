// First page of /book: sign in with LINE (main channel) or with email + password, before booking.
// Also handles "forgot password" and the reset link (/book?reset=<token>).
import { useState, type CSSProperties, type FormEvent } from 'react';
import { api } from '../api';
import { C } from '../lib/constants';
import { VENUE } from '../../shared/venue';
import { errText, useLang } from './i18n';
import LangSwitch from './LangSwitch';

type Mode = 'start' | 'login' | 'signup' | 'forgot' | 'sent' | 'reset';

const LINE_GREEN = '#06C755';
const input: CSSProperties = { minHeight: 48, border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 12, padding: '0 14px', fontSize: 16, color: C.ink, width: '100%' };
const lbl: CSSProperties = { display: 'grid', gap: 6, fontSize: 13, fontWeight: 500 };
const big: CSSProperties = { minHeight: 52, borderRadius: 14, fontSize: 15, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, textDecoration: 'none', width: '100%' };

/** Speech-bubble mark for the LINE button. */
const Bubble = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="#FFFFFF" d="M12 3C6.5 3 2 6.6 2 11c0 3.9 3.5 7.2 8.3 7.9.3.1.8.2.9.5.1.3.1.7 0 1l-.1.9c0 .3-.2 1 .9.5s5.9-3.5 8-6C21.4 14.3 22 12.7 22 11c0-4.4-4.5-8-10-8Z" /></svg>
);

export default function GuestLogin({ line, resetToken, notice, onDone }: { line: boolean; resetToken: string | null; notice: string | null; onDone: () => void }) {
  const [lang, t] = useLang();
  const a = t.auth;
  const [mode, setMode] = useState<Mode>(resetToken ? 'reset' : 'start');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ code?: string; message: string } | null>(null);
  const [heroOk, setHeroOk] = useState(true);
  const go = (m: Mode) => { setMode(m); setErr(null); setPw(''); };

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const pwOk = mode === 'login' ? pw.length > 0 : pw.length >= 8;
  const can = !busy && (mode === 'forgot' ? emailOk : mode === 'reset' ? pwOk : emailOk && pwOk);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!can) return;
    setBusy(true); setErr(null);
    try {
      if (mode === 'login') await api.guestLogin(email, pw);
      else if (mode === 'signup') await api.signup(email, pw);
      else if (mode === 'reset') await api.resetPw(resetToken!, pw);
      else if (mode === 'forgot') { await api.forgot(email, lang); setBusy(false); go('sent'); return; }
      if (mode === 'reset') history.replaceState(null, '', location.pathname + `?lang=${lang}`);
      onDone();
    } catch (ex) {
      const x = ex as { code?: string; message: string };
      setErr(x);
      // Signing up with an email that already has an account: switch to sign in, keeping the email.
      if (x.code === 'email-taken') { setMode('login'); setPw(''); }
      setBusy(false);
    }
  };

  const pwField = (label: string, auto: string) => (
    <label style={lbl}>{label}
      <span style={{ position: 'relative', display: 'block' }}>
        <input value={pw} onChange={e => setPw(e.target.value)} type={show ? 'text' : 'password'} autoComplete={auto} maxLength={200} style={{ ...input, paddingRight: 72 }} />
        <button type="button" onClick={() => setShow(v => !v)} style={{ position: 'absolute', right: 6, top: 6, height: 36, padding: '0 10px', border: 0, borderRadius: 8, background: C.seg, fontSize: 12, cursor: 'pointer', color: C.ink }}>{show ? a.hide : a.show}</button>
      </span>
    </label>
  );
  const tab = (m: 'login' | 'signup', label: string) => {
    const on = mode === m;
    return <button type="button" onClick={() => go(m)} aria-pressed={on} style={{ flex: 1, height: 36, border: 0, borderRadius: 10, fontSize: 13, fontWeight: on ? 600 : 500, cursor: 'pointer', background: on ? '#FFFFFF' : 'transparent', color: on ? C.ink : C.muted, boxShadow: on ? '0 1px 2px rgba(0,0,0,.12)' : 'none' }}>{label}</button>;
  };
  const shown = err ? errText(t, lang, err) : notice === 'failed' ? a.lineFailed : notice === 'line-off' ? a.lineOff : null;

  return (
    <>
      <div style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 10, minHeight: 32, padding: '12px 20px', borderBottom: `1px solid ${C.grid}` }}>
        <div style={{ display: 'grid', lineHeight: 1.25, minWidth: 0 }}>
          <span style={{ fontSize: 11, color: C.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.tagline}</span>
          <span style={{ fontSize: 15, fontWeight: 600 }}>{VENUE.name}</span>
        </div>
        <LangSwitch />
      </div>

      <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: '16px 20px calc(24px + env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 18 }}>
        {heroOk
          ? <img src="/hero.jpg" alt={t.heroAlt} onError={() => setHeroOk(false)} style={{ height: 170, flex: 'none', width: '100%', objectFit: 'cover', borderRadius: 16 }} />
          : <div style={{ height: 170, flex: 'none', borderRadius: 16, background: 'linear-gradient(180deg,#F6D2A8 0%,#EBA27E 55%,#9C7F9E 100%)' }} />}
        <div style={{ display: 'grid', gap: 6 }}>
          <h1 style={{ margin: 0, fontWeight: 600, fontSize: 24, lineHeight: 1.2 }}>{mode === 'forgot' || mode === 'sent' ? a.forgotHead : mode === 'reset' ? a.resetHead : t.bookHead}</h1>
          <span style={{ fontSize: 13, color: C.muted, lineHeight: 1.6 }}>{mode === 'forgot' ? a.forgotNote : mode === 'reset' ? '' : mode === 'sent' ? '' : a.intro}</span>
        </div>

        {shown && <div role="alert" style={{ background: '#F6DEDB', color: C.danger, borderRadius: 12, padding: '12px 14px', fontSize: 13, lineHeight: 1.5 }}>{shown}</div>}

        {(mode === 'start' || mode === 'login' || mode === 'signup') && (
          <>
            <div style={{ display: 'grid', gap: 6 }}>
              {line && <a href={`/api/public/line/start?lang=${lang}`} style={{ ...big, background: LINE_GREEN, color: '#FFFFFF', border: 0 }}>
                <Bubble />{a.line}
              </a>}
            </div>
            {line && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: C.muted, fontSize: 12 }}>
                <span style={{ flex: 1, height: 1, background: C.line }} />{a.or}<span style={{ flex: 1, height: 1, background: C.line }} />
              </div>
            )}
            {mode === 'start' ? (
              <button type="button" onClick={() => go('login')} style={{ ...big, background: '#FFFFFF', color: C.ink, border: `1px solid ${C.line2}` }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>
                {a.email}
              </button>
            ) : (
              <form onSubmit={submit} style={{ display: 'grid', gap: 14, border: `1px solid ${C.line}`, borderRadius: 16, padding: 16 }}>
                <div style={{ display: 'flex', background: C.seg, borderRadius: 12, padding: 3 }}>{tab('login', a.tabLogin)}{tab('signup', a.tabSignup)}</div>
                <label style={lbl}>{a.emailLbl}<input value={email} onChange={e => setEmail(e.target.value)} type="email" autoComplete="email" inputMode="email" maxLength={120} style={input} autoFocus /></label>
                {pwField(mode === 'signup' ? a.pwNew : a.pw, mode === 'signup' ? 'new-password' : 'current-password')}
                <button type="submit" disabled={!can} style={{ ...big, border: 0, background: can ? C.accent : C.disabled, color: '#FFFFFF', cursor: can ? 'pointer' : 'not-allowed' }}>{busy ? a.wait : mode === 'signup' ? a.submitSignup : a.submitLogin}</button>
                {mode === 'login' && <button type="button" onClick={() => go('forgot')} style={{ justifySelf: 'center', border: 0, background: 'none', color: C.ink, fontSize: 13, textDecoration: 'underline', cursor: 'pointer', padding: 4 }}>{a.forgot}</button>}
              </form>
            )}
            <span style={{ fontSize: 12, color: C.muted, lineHeight: 1.6, textAlign: 'center' }}>{a.privacy}</span>
          </>
        )}

        {mode === 'forgot' && (
          <form onSubmit={submit} style={{ display: 'grid', gap: 14 }}>
            <label style={lbl}>{a.emailLbl}<input value={email} onChange={e => setEmail(e.target.value)} type="email" autoComplete="email" inputMode="email" maxLength={120} style={input} autoFocus /></label>
            <button type="submit" disabled={!can} style={{ ...big, border: 0, background: can ? C.accent : C.disabled, color: '#FFFFFF', cursor: can ? 'pointer' : 'not-allowed' }}>{busy ? a.wait : a.forgotSend}</button>
          </form>
        )}
        {mode === 'sent' && <div style={{ background: '#E3EFEA', color: '#1E5E57', borderRadius: 12, padding: '14px 16px', fontSize: 13, lineHeight: 1.6 }}>{a.forgotSent}</div>}
        {mode === 'reset' && (
          <form onSubmit={submit} style={{ display: 'grid', gap: 14 }}>
            {pwField(a.pwNew, 'new-password')}
            <button type="submit" disabled={!can} style={{ ...big, border: 0, background: can ? C.accent : C.disabled, color: '#FFFFFF', cursor: can ? 'pointer' : 'not-allowed' }}>{busy ? a.wait : a.resetSubmit}</button>
          </form>
        )}
        {(mode === 'forgot' || mode === 'sent' || mode === 'reset') && (
          <button type="button" onClick={() => { if (mode === 'reset') history.replaceState(null, '', location.pathname + `?lang=${lang}`); go('login'); }}
            style={{ justifySelf: 'start', alignSelf: 'flex-start', border: 0, background: 'none', color: C.ink, fontSize: 13, cursor: 'pointer', padding: 4 }}>{a.backToLogin}</button>
        )}
      </div>
    </>
  );
}
