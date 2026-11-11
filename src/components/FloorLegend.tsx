import type { FloorKey } from '../lib/status';
import { FLOOR_BUSY, FLOOR_FREE } from '../lib/status';
import { C, MONO } from '../lib/constants';

/** A sample drawn like a small table, showing the same text a table shows. */
function Sample({ k }: { k: FloorKey }) {
  return (
    <span style={{ flex: 'none', width: 40, height: 22, borderRadius: 5, background: k.fill, color: k.ink, border: k.border, boxShadow: k.ring ? `0 0 0 2px ${k.ring}` : 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontFamily: MONO, fontSize: 9.5, fontWeight: 600, whiteSpace: 'nowrap' }}>{k.sample}</span>
  );
}

function Group({ title, items, column }: { title: string; items: FloorKey[]; column: boolean }) {
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <span style={{ fontSize: 11, fontWeight: 600, color: C.ink, letterSpacing: '.02em' }}>{title}</span>
      <div style={{ display: 'flex', flexDirection: column ? 'column' : 'row', flexWrap: column ? 'nowrap' : 'wrap', gap: column ? 7 : '6px 14px' }}>
        {items.map(k => (
          <span key={k.label} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: C.ink, lineHeight: 1.3 }}>
            <Sample k={k} />{k.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Floor-plan colour key in two groups (free / booked or occupied) plus what the numbers on a table mean. */
export default function FloorLegend({ column = false, at }: { column?: boolean; at: string }) {
  return (
    <div style={{ display: column ? 'grid' : 'flex', flexWrap: 'wrap', gap: column ? 14 : '10px 28px', alignItems: 'flex-start' }}>
      <Group title="โต๊ะว่าง" items={FLOOR_FREE} column={column} />
      <Group title={`มีจอง · มีลูกค้า ณ ${at}`} items={FLOOR_BUSY} column={column} />
      <span style={{ fontSize: 11, color: C.muted, lineHeight: 1.6, flexBasis: '100%' }}>
        ตัวเลขบนโต๊ะ: <b style={{ fontFamily: MONO, color: C.ink }}>4 ที่</b> = จำนวนที่นั่ง · <b style={{ fontFamily: MONO, color: C.ink }}>2/4</b> = ลูกค้า/ที่นั่ง · <b style={{ fontFamily: MONO, color: C.ink }}>→19:30</b> = เวลาที่ลูกค้าจองจะมาถึง
      </span>
    </div>
  );
}
