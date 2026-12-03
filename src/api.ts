import type { BookDays, Booking, Capacity, Channel, Deposit, Layout, MenuPick, SetMenu, Settings, Status, Zone } from './types';

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}

async function req<T>(method: string, path: string, data?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch('/api/' + path, {
      method,
      credentials: 'same-origin',
      headers: data !== undefined ? { 'content-type': 'application/json' } : undefined,
      body: data !== undefined ? JSON.stringify(data) : undefined,
    });
  } catch {
    throw new ApiError(0, 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ต', 'network');
  }
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, out.error || `เกิดข้อผิดพลาด (${res.status})`, out.code);
  return out as T;
}

export interface BookingPatch {
  start?: number; dur?: number; tables?: string[]; status?: Status;
  date?: string; name?: string; pax?: number; phone?: string; note?: string; channel?: Channel;
  email?: string; minSpend?: number | null; deposit?: Omit<Deposit, 'at'> | null; diets?: string[]; spice?: string | null;
  /** Skip the table-reset buffer (staff confirmed back-to-back seating). */
  allowTight?: boolean;
}

export interface HistoryStats { total: number; guests: number; done: number; noshow: number; avg_dur: number | null; top_channel: string | null }
export interface Slot { time: number; ok: boolean }
export interface GuestTable { id: string; label: string; floor: number; x: number; y: number; seats: number; shape: 'rect' | 'round'; chairs: 'lr' | 'tb'; rot: number; zone: Zone }
/** One area for the guest: can the party sit there at that time (why not), and its Minimum Spending (0 = none). */
export type AreaWhy = 'max' | 'min' | 'size' | 'full';
/** min / max: smallest and largest party the area takes. */
export interface GuestArea { zone: Zone; ok: boolean; why: AreaWhy | null; min: number; max: number; price: number | null; extra?: number }
/** The signed-in guest (LINE or email account) and the details from their last booking. */
export interface GuestMe { name: string; email: string | null; via: 'line' | 'email'; picture: string | null; first: string; last: string; cc: string; phone: string }
/** A booking on the guest's "My bookings" list. */
export interface MyBooking {
  no: string; date: string; time: number; dur: number; pax: number; status: string; zone: Zone | null;
  minSpend: number | null; paid: boolean;
  /** Change online (not for event bookings) / cancel online. */
  canChange: boolean; canCancel: boolean;
  /** Event bookings: sets picked, deposit deadline, slip sent. */
  menu: MenuPick[] | null; payBy: string | null; slip: boolean;
  name: string; cc: string; phone: string; email: string; contact: string; note: string; diets: string[]; spice: string;
}
export interface GuestAreas { tables: GuestTable[]; areas: GuestArea[]; holiday: boolean; event: boolean }
/** An event day on the guest page: its sittings (free for this party or not) and set menus. */
export interface GuestEvent { name: string; detail: string; payMin: number; surcharge: Partial<Record<Zone, number>>; sittings: { start: number; end: number; ok: boolean }[]; menus: (SetMenu & { photos: string[] })[] }
/** Deposit of an event booking: amount, deadline, PromptPay QR payload (null = pay through the restaurant) and slip. */
export interface PayInfo {
  no: string; date: string; time: number; dur: number; pax: number; status: string; due: number | null; paid: boolean;
  payBy: string | null; slip: boolean; menu: MenuPick[] | null; qr: string | null; payee: string;
}
type Booked = { no: string; date: string; time: number; dur?: number; pax: number; minSpend: number | null; status: string; payBy?: string | null };
export interface NewBooking { date: string; name: string; pax: number; start: number; dur: number; channel: string; phone: string; note: string; email?: string; status?: 'pending' | 'confirmed' | 'seated'; tables?: string[]; minSpend?: number | null }

export const api = {
  session: () => req<{ staff: boolean }>('GET', 'session'),
  login: (password: string) => req<{ staff: boolean }>('POST', 'login', { password }),
  logout: () => req<{ staff: boolean }>('POST', 'logout', {}),

  pendingBookings: () => req<{ bookings: Booking[] }>('GET', 'bookings/pending'),
  bookings: (from: string, to: string) => req<{ bookings: Booking[] }>('GET', `bookings?from=${from}&to=${to}`),
  createBooking: (b: NewBooking) => req<{ booking: Booking }>('POST', 'bookings', b),
  patchBooking: (id: string, p: BookingPatch) =>
    req<{ booking: Booking }>('PATCH', `bookings/${encodeURIComponent(id)}`, p),
  history: (range: string, status: string, q: string) =>
    req<{ rows: Booking[]; stats: HistoryStats }>('GET', `history?range=${range}&status=${status}&q=${encodeURIComponent(q)}`),

  layouts: () => req<{ layouts: Record<string, Layout>; dayLayout: Record<string, string> }>('GET', 'layouts'),
  saveLayout: (id: string, l: { name: string; tables: Layout['tables']; capacity: Capacity }) => req<{ ok: true }>('PUT', `layouts/${id}`, l),
  createLayout: (l: { name: string; tables: Layout['tables']; capacity: Capacity; date?: string }) => req<{ id: string }>('POST', 'layouts', l),
  deleteLayout: (id: string) => req<{ ok: true }>('DELETE', `layouts/${id}`),
  settings: () => req<{ settings: Settings }>('GET', 'settings'),
  saveSettings: (s: Settings) => req<{ settings: Settings }>('PUT', 'settings', s),
  setDayLayout: (date: string, layoutId: string) => req<{ ok: true }>('PUT', `day-layouts/${date}`, { layoutId }),

  publicConfig: () => req<{ online: boolean; events: { date: string; name: string }[]; days?: BookDays; maxPax?: number }>('GET', 'public/config'),
  me: () => req<{ guest: GuestMe | null; line: boolean }>('GET', 'public/me'),
  signup: (email: string, password: string) => req<{ ok: true }>('POST', 'public/signup', { email, password }),
  guestLogin: (email: string, password: string) => req<{ ok: true }>('POST', 'public/login', { email, password }),
  guestLogout: () => req<{ ok: true }>('POST', 'public/logout', {}),
  forgot: (email: string, lang: string) => req<{ ok: true }>('POST', 'public/forgot', { email, lang }),
  resetPw: (token: string, password: string) => req<{ ok: true }>('POST', 'public/reset', { token, password }),
  availability: (date: string, pax: number, excl = '') => req<{ date: string; slots: Slot[]; fits: boolean; event: GuestEvent | null }>('GET', `public/availability?date=${date}&pax=${pax}${excl ? '&excl=' + encodeURIComponent(excl) : ''}`),
  guestAreas: (date: string, time: number, pax: number, excl = '') => req<GuestAreas>('GET', `public/areas?date=${date}&time=${time}&pax=${pax}${excl ? '&excl=' + encodeURIComponent(excl) : ''}`),
  myBookings: () => req<{ bookings: MyBooking[] }>('GET', 'public/my-bookings'),
  changeMine: (no: string, g: unknown) => req<Booked>('PUT', `public/my-bookings/${encodeURIComponent(no)}`, g),
  cancelMine: (no: string) => req<{ ok: true }>('POST', `public/my-bookings/${encodeURIComponent(no)}/cancel`),
  guestBook: (g: unknown) => req<Booked>('POST', 'public/bookings', g),
  payInfo: (no: string) => req<PayInfo>('GET', `public/my-bookings/${encodeURIComponent(no)}/pay`),
  menuPhotos: (menus: string[]) => req<{ photos: { id: string; menuId: string }[] }>('GET', `menu-photos?menus=${menus.map(encodeURIComponent).join(',')}`),
  addMenuPhoto: (menuId: string, image: string) => req<{ id: string; menuId: string }>('POST', 'menu-photos', { menuId, image }),
  deleteMenuPhoto: (id: string) => req<{ ok: true }>('DELETE', `menu-photos/${encodeURIComponent(id)}`),
  sendSlip: (no: string, image: string) => req<{ ok: true }>('POST', `public/my-bookings/${encodeURIComponent(no)}/slip`, { image }),
  slip: (id: string) => req<{ image: string; at: string }>('GET', `bookings/${encodeURIComponent(id)}/slip`),
};
