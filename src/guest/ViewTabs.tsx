// Two tabs at the top of the guest page: book a new table, or see "My bookings" (status, payment, changes).
import { C } from '../lib/constants';
import type { Dict } from './i18n';

export default function ViewTabs({ view, count, onPick, t }: { view: 'book' | 'mine'; count: number | null; onPick: (v: 'book' | 'mine') => void; t: Dict }) {
  const tab = (v: 'book' | 'mine', label: string, badge?: number | null) => {
    const on = view === v;
    return (
      <button type="button" role="tab" aria-selected={on} onClick={() => onPick(v)}
        style={{ flex: 1, minHeight: 42, border: 0, borderRadius: 10, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 14, fontWeight: 600,
          background: on ? C.ink : 'transparent', color: on ? '#FFFFFF' : C.muted, boxShadow: on ? '0 1px 2px rgba(0,0,0,.12)' : 'none' }}>
        {label}
        {badge ? <span style={{ minWidth: 20, height: 20, borderRadius: 10, padding: '0 6px', fontSize: 11, lineHeight: '20px', background: on ? '#FFFFFF' : C.accent, color: on ? C.ink : '#FFFFFF' }}>{badge}</span> : null}
      </button>
    );
  };
  return (
    <div role="tablist" style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 13, background: C.bg, border: `1px solid ${C.line}` }}>
      {tab('book', t.mine.newTab)}
      {tab('mine', t.mine.title, count)}
    </div>
  );
}
