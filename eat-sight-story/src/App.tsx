import { useApp } from './store';
import { C } from './lib/constants';
import Header from './components/Header';
import DateBar from './components/DateBar';
import Workspace from './components/Workspace';
import BookingForm from './components/BookingForm';
import History from './components/History';
import GuestBooking from './components/GuestBooking';
import Toast from './components/Toast';

export default function App() {
  const s = useApp();
  const isWork = s.screen === 'timeline' || s.screen === 'floor';
  return (
    <div style={{ height: '100vh', minHeight: 700, display: 'flex', flexDirection: 'column', background: C.bg }}>
      <Header />
      {isWork && <DateBar />}
      {isWork && <Workspace />}
      {s.screen === 'form' && <BookingForm />}
      {s.screen === 'history' && <History />}
      {s.screen === 'guest' && <GuestBooking />}
      <Toast />
    </div>
  );
}
