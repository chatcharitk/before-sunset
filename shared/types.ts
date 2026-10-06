export type Channel = 'Phone' | 'LINE' | 'WhatsApp' | 'Email' | 'Online' | 'Walk-in';
export type Status = 'confirmed' | 'seated' | 'done' | 'cancelled' | 'noshow';
export type Screen = 'timeline' | 'floor' | 'form' | 'history' | 'guest';

export interface Deposit { amt: number; method: string }

export interface Booking {
  id: string;
  no: string;
  date: string; // YYYY-MM-DD
  name: string;
  pax: number;
  start: number; // minutes from midnight
  dur: number; // minutes
  channel: Channel;
  phone: string;
  email: string | null;
  /** Guest's preferred confirmation channel (online bookings). */
  contactVia: string | null;
  note: string;
  tables: string[];
  status: Status;
  deposit: Deposit | null;
}

export interface Table {
  id: string;
  label: string;
  floor: number;
  x: number; // % of floor width (centre)
  y: number; // % of floor height (centre)
  seats: number;
  shape: 'rect' | 'round';
  chairs: 'lr' | 'tb';
  rot: number;
}

/** Guests allowed in house at once. Floor limits are optional (missing or 0 = no floor limit). */
export interface Capacity { total: number; floors: Record<string, number> }

export interface Layout { name: string; tables: Table[]; capacity: Capacity }

export interface DragState { id: string; rowId: string; mode: 'move' | 'resize'; dm: number; dy: number }

export interface FormState {
  channel: Channel;
  name: string;
  phone: string;
  pax: number;
  date: string;
  time: number;
  dur: number | null;
  note: string;
}

export interface GuestState {
  step: 1 | 2 | 3 | 4;
  pax: number;
  date: string;
  time: number | null;
  zone: string;
  occasion: string;
  first: string;
  last: string;
  cc: string;
  phone: string;
  email: string;
  contact: string;
  diets: string[];
  note: string;
  agree: boolean;
  submitting: boolean;
  error: string | null;
  no: string;
}

export interface AppState {
  /** null while the session check is in flight. */
  authed: boolean | null;
  /** Layouts and the first bookings window have loaded. */
  ready: boolean;
  /** A form submission is in flight. */
  busy: boolean;
  layouts: Record<string, Layout>;
  dayLayout: Record<string, string>;
  bookings: Booking[];
  screen: Screen;
  date: string;
  floor: number;
  time: number;
  /** Booking list filter (see src/lib/pool.ts). */
  filter: 'all' | 'attention' | 'upcoming' | 'seated' | 'closed';
  /** Booking list search. */
  poolQ: string;
  edit: boolean;
  draft: Table[] | null;
  /** Layout name and capacity being edited alongside `draft`. */
  draftName: string;
  draftCap: Capacity | null;
  selB: string | null;
  selT: string | null;
  drag: DragState | null;
  dragOver: string | null;
  dragging: string | null;
  toast: string | null;
  newLayoutName: string;
  histRange: 'past' | 'upcoming' | 'all';
  histStatus: 'all' | 'done' | 'noshow' | 'cancelled' | 'active';
  histQ: string;
  form: FormState;
}

export type DispKind = 'cancelled' | 'noshow' | 'done' | 'over' | 'seated' | 'late' | 'needs' | 'partial' | 'confirmed';
export interface Disp { k: DispKind; label: string; c: string; bg: string }
