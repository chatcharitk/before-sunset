import { useApp } from '../store';
import { C } from '../lib/constants';
import BookingPool from './BookingPool';
import Timeline from './Timeline';
import FloorPlan from './FloorPlan';
import SidePanel from './SidePanel';

/** Timeline / floor-plan screens: booking list · main view · detail panel. */
export default function Workspace() {
  const { screen } = useApp();
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: 'minmax(210px,0.8fr) minmax(0,2.8fr) minmax(190px,0.75fr)' }}>
      <BookingPool />
      <main style={{ minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', padding: '14px 18px', gap: 10 }}>
        {screen === 'timeline' ? <Timeline /> : <FloorPlan />}
      </main>
      <aside style={{ borderLeft: `1px solid ${C.line}`, background: '#FFFFFF', overflow: 'auto', padding: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <SidePanel />
      </aside>
    </div>
  );
}
