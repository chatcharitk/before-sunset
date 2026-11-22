import { useEffect, useState } from 'react';
import GuestFlow from './GuestFlow';
import { api } from '../api';
import { C } from '../lib/constants';
import { LANGS, useLang } from './i18n';

/** Public /book page: mobile-first, centred column on larger screens. Shows a notice while online booking is off. */
export default function GuestPage() {
  const [online, setOnline] = useState<boolean | null>(null);
  const [lang, t] = useLang();
  // Page language and tab title follow the guest's choice.
  useEffect(() => { document.documentElement.lang = LANGS.find(l => l.id === lang)!.html; document.title = `${t.title} · Before Sunset`; }, [lang, t]);
  useEffect(() => { api.publicConfig().then(c => setOnline(c.online)).catch(() => setOnline(false)); }, []);

  return (
    <div style={{ minHeight: '100dvh', background: '#F6F5F2', display: 'flex', justifyContent: 'center' }}>
      <div style={{ width: '100%', maxWidth: 480, height: '100dvh', display: 'flex', flexDirection: 'column', background: '#FFFFFF', boxShadow: '0 0 0 1px #ECEAE5' }}>
        {online === null ? null : online ? <GuestFlow /> : (
          <div style={{ flex: 1, display: 'grid', alignContent: 'center', justifyItems: 'center', gap: 10, padding: 32, textAlign: 'center' }}>
            <span style={{ fontSize: 11, color: C.muted }}>{t.tagline}</span>
            <span style={{ fontSize: 22, fontWeight: 700 }}>Before Sunset</span>
            <span style={{ fontSize: 16, fontWeight: 600, marginTop: 12 }}>{t.notOnline}</span>
            <span style={{ fontSize: 13, color: C.muted, lineHeight: 1.7 }}>{t.notOnlineNote}</span>
          </div>
        )}
      </div>
    </div>
  );
}
