import type { Booking, Capacity, Channel, Deposit, Layout, Settings, Status, Zone } from './types';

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
export interface GuestArea { zone: Zone; ok: boolean; why: 'max' | 'solo' | 'size' | 'full' | null; max: number; price: number | null }
export interface GuestAreas { tables: GuestTable[]; areas: GuestArea[]; holiday: boolean }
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

  publicConfig: () => req<{ online: boolean }>('GET', 'public/config'),
  availability: (date: string, pax: number) => req<{ date: string; slots: Slot[] }>('GET', `public/availability?date=${date}&pax=${pax}`),
  guestAreas: (date: string, time: number, pax: number) => req<GuestAreas>('GET', `public/areas?date=${date}&time=${time}&pax=${pax}`),
  guestBook: (g: unknown) => req<{ no: string; date: string; time: number; pax: number; minSpend: number | null; status: string }>('POST', 'public/bookings', g),
};
