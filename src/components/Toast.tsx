import { useApp } from '../store';
import { C } from '../lib/constants';

export default function Toast() {
  const { toast } = useApp();
  if (!toast) return null;
  return (
    <div role="status" style={{ position: 'fixed', left: '50%', bottom: 24, transform: 'translateX(-50%)', background: C.ink, color: '#FFFFFF', padding: '11px 18px', borderRadius: 10, fontSize: 13, boxShadow: '0 6px 24px rgba(28,27,25,.25)', maxWidth: 560, zIndex: 20 }}>
      {toast}
    </div>
  );
}
