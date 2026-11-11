import { useEffect } from 'react';
import { store, useApp } from './store';
import { C } from './lib/constants';
import Header from './components/Header';
import DateBar from './components/DateBar';
import Workspace from './components/Workspace';
import BookingForm from './components/BookingForm';
import History from './components/History';
import Settings from './components/Settings';
import Payments from './components/Payments';
import LiveView from './components/LiveView';
import Login from './components/Login';
import Toast from './components/Toast';

/** Staff app (everything except /book). */
export default function App() {
  const s = useApp();
  useEffect(() => { void store.start(); }, []);

  if (s.authed === null) return <Centered>กำลังโหลด…</Centered>;
  if (!s.authed) return <><Login /><Toast /></>;
  if (!s.ready) return <><Centered>กำลังโหลดข้อมูลการจอง…</Centered><Toast /></>;

  if (s.mode === 'live') return (
    <div style={{ height: '100dvh', display: 'flex', flexDirection: 'column', background: C.bg }}>
      <Header />
      <LiveView />
      <Toast />
    </div>
  );

  const isWork = s.screen === 'timeline' || s.screen === 'floor';
  return (
    <div style={{ height: '100vh', minHeight: 700, display: 'flex', flexDirection: 'column', background: C.bg }}>
      <Header />
      {isWork && <DateBar />}
      {isWork && <Workspace />}
      {s.screen === 'form' && <BookingForm />}
      {s.screen === 'history' && <History />}
      {s.screen === 'payments' && <Payments />}
      {s.screen === 'settings' && <Settings />}
      <Toast />
    </div>
  );
}

const Centered = ({ children }: { children: string }) => (
  <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, color: C.muted, background: C.bg }}>{children}</div>
);
