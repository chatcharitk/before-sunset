import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api';
import { store } from '../store';
import { C } from '../lib/constants';

export default function Login() {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(false);
  useEffect(() => { api.publicConfig().then(c => setOnline(c.online)).catch(() => {}); }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pw || busy) return;
    setBusy(true); setErr(null);
    try { await store.login(pw); } catch (x) { setErr((x as Error).message); setBusy(false); }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: C.bg }}>
      <form onSubmit={submit} style={{ width: '100%', maxWidth: 360, display: 'grid', gap: 18, background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 18, padding: 30 }}>
        <div style={{ display: 'grid', gap: 4 }}>
          <span style={{ fontWeight: 700, fontSize: 22 }}>Eat Sight Story</span>
          <span style={{ fontSize: 13, color: C.muted }}>ระบบจัดการโต๊ะ · สำหรับพนักงาน</span>
        </div>
        <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 500, color: C.muted }}>
          รหัสผ่านพนักงาน
          <input type="password" value={pw} onChange={e => setPw(e.target.value)} autoFocus autoComplete="current-password"
            style={{ border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 8, padding: '11px 12px', fontSize: 14, color: C.ink }} />
        </label>
        {err && <span role="alert" style={{ fontSize: 13, color: C.danger }}>{err}</span>}
        <button type="submit" disabled={!pw || busy}
          style={{ border: 0, borderRadius: 10, padding: 13, fontSize: 14, fontWeight: 600, cursor: pw && !busy ? 'pointer' : 'not-allowed', background: pw && !busy ? C.accent : C.disabled, color: '#FFFFFF' }}>
          {busy ? 'กำลังเข้าสู่ระบบ…' : 'เข้าสู่ระบบ'}
        </button>
        {online && <a href="/book" style={{ fontSize: 12, textAlign: 'center' }}>ลูกค้า: จองโต๊ะออนไลน์ →</a>}
      </form>
    </div>
  );
}
