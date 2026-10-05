import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import GuestPage from './guest/GuestPage';
import './styles.css';

const isGuest = /^\/book\/?$/.test(location.pathname);
if (isGuest) document.title = 'จองโต๊ะ · Eat Sight Story';

createRoot(document.getElementById('root')!).render(<StrictMode>{isGuest ? <GuestPage /> : <App />}</StrictMode>);
