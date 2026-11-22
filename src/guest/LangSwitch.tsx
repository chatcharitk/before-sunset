import { C } from '../lib/constants';
import { LANGS, setLang, useLang } from './i18n';

/** TH / EN / 中文 switch. */
export default function LangSwitch() {
  const [lang, t] = useLang();
  return (
    <div role="group" aria-label={t.language} style={{ marginLeft: 'auto', display: 'flex', background: C.seg, borderRadius: 16, padding: 2, flex: 'none' }}>
      {LANGS.map(l => {
        const on = l.id === lang;
        return (
          <button key={l.id} type="button" onClick={() => setLang(l.id)} aria-pressed={on} lang={l.html}
            style={{ border: 0, borderRadius: 14, minWidth: 40, height: 28, padding: '0 10px', fontSize: 12, fontWeight: on ? 600 : 500, cursor: 'pointer', background: on ? '#FFFFFF' : 'transparent', color: on ? C.ink : C.muted, boxShadow: on ? '0 1px 2px rgba(0,0,0,.12)' : 'none' }}>{l.label}</button>
        );
      })}
    </div>
  );
}

