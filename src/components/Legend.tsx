import type { LegendItem } from '../lib/status';
import { C } from '../lib/constants';

export function Swatch({ item, size = 11, round = false }: { item: LegendItem; size?: number; round?: boolean }) {
  return (
    <span style={{ flex: 'none', width: size, height: size, borderRadius: round ? '50%' : 3, background: item.fill,
      border: item.border ? `1.5px solid ${item.border}` : 'none', boxShadow: item.ring ? `0 0 0 1.5px ${item.ring}` : 'none' }} />
  );
}

/** Status colour key; `column` stacks it vertically (floor plan side column). */
export default function Legend({ items, column = false }: { items: LegendItem[]; column?: boolean }) {
  return (
    <div style={{ display: 'flex', flexDirection: column ? 'column' : 'row', flexWrap: column ? 'nowrap' : 'wrap', gap: column ? 7 : 12, fontSize: 12, color: C.muted }}>
      {items.map(it => (
        <span key={it.label} style={{ display: 'flex', alignItems: 'center', gap: 6, whiteSpace: column ? 'normal' : 'nowrap', lineHeight: 1.3 }}>
          <Swatch item={it} />{it.label}
        </span>
      ))}
    </div>
  );
}
