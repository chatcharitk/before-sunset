import { FLOOR_KEY } from '../lib/status';
import { C } from '../lib/constants';

/** Floor-plan colour key: plain swatches, one or two words each. */
export default function FloorLegend({ column = false }: { column?: boolean }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: column ? '1fr' : 'repeat(auto-fill, minmax(130px, 1fr))', gap: column ? 8 : '10px 8px' }}>
      {FLOOR_KEY.map(k => (
        <span key={k.label} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: C.ink, whiteSpace: 'nowrap', minWidth: 0 }}>
          <span style={{ flex: 'none', width: 22, height: 16, borderRadius: 4, boxSizing: 'border-box', background: k.fill, border: k.border, boxShadow: k.ring ? `0 0 0 2px ${k.ring}` : 'none' }} />
          {k.label}
        </span>
      ))}
    </div>
  );
}
