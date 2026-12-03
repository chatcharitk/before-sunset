import { useEffect, useState } from 'react';
import GuestFlow from './GuestFlow';
import GuestLogin from './GuestLogin';
import { api, type GuestMe } from '../api';
import { C } from '../lib/constants';
import { LANGS, useLang } from './i18n';

/** Public /book page: mobile-first, centred column on larger screens. Guests sign in (LINE or email) before booking. */
export default function GuestPage() {
  const [online, setOnline] = useState<boolean | null>(null);
  const [me, setMe] = useState<{ guest: GuestMe | null; line: boolean } | null>(null);
  const [lang, t] = useLang();
  // ?reset=<token> from the password email; ?login=failed|line-off after a LINE attempt. Read once, then dropped from the address.
  const [params] = useState(() => new URLSearchParams(location.search));
  const [resetToken, setResetToken] = useState(params.get('reset'));
  const [notice, setNotice] = useState(params.get('login'));
  useEffect(() => { if (notice) history.replaceState(null, '', location.pathname + `?lang=${lang}`); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // /book?view=mine: remember it through sign-in (LINE sends the guest back to plain /book).
  useEffect(() => { try { if (params.get('view') === 'mine') sessionStorage.setItem('bs-view', 'mine'); } catch { /* no storage */ } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Page language and tab title follow the guest's choice.
  useEffect(() => { document.documentElement.lang = LANGS.find(l => l.id === lang)!.html; document.title = `${t.title} · Before Sunset`; }, [lang, t]);
  const loadMe = () => api.me().then(setMe).catch(() => setMe({ guest: null, line: false }));
  useEffect(() => {
    api.publicConfig().then(c => setOnline(c.online)).catch(() => setOnline(false));
    void loadMe();
  }, []);
  const signOut = async () => { await api.guestLogout().catch(() => {}); setNotice(null); setMe(m => ({ guest: null, line: m?.line ?? false })); };

  return (
    <div style={{ minHeight: '100dvh', background: '#F6F5F2', display: 'flex', justifyContent: 'center' }}>
      <div style={{ width: '100%', maxWidth: 480, height: '100dvh', display: 'flex', flexDirection: 'column', background: '#FFFFFF', boxShadow: '0 0 0 1px #ECEAE5' }}>
        {online === null || me === null ? null : !online ? (
          <div style={{ flex: 1, display: 'grid', alignContent: 'center', justifyItems: 'center', gap: 10, padding: 32, textAlign: 'center' }}>
            <span style={{ fontSize: 22, fontWeight: 700 }}>Before Sunset</span>
            <span style={{ fontSize: 16, fontWeight: 600, marginTop: 12 }}>{t.notOnline}</span>
            <span style={{ fontSize: 13, color: C.muted, lineHeight: 1.7 }}>{t.notOnlineNote}</span>
          </div>
        ) : me.guest && !resetToken ? (
          <GuestFlow me={me.guest} onSignOut={signOut} onExpired={() => setMe(m => ({ guest: null, line: m?.line ?? false }))} />
        ) : (
          <GuestLogin line={me.line} resetToken={me.guest ? null : resetToken} notice={notice} onDone={() => { setNotice(null); setResetToken(null); void loadMe(); }} />
        )}
      </div>
    </div>
  );
}
