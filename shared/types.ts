export type Channel = 'Phone' | 'LINE' | 'WhatsApp' | 'Email' | 'Online' | 'Walk-in';
/** 'pending' = table reserved, waiting for the guest to pay the Minimum Spending. */
export type Status = 'pending' | 'confirmed' | 'seated' | 'done' | 'cancelled' | 'noshow';
export type Screen = 'timeline' | 'floor' | 'form' | 'payments' | 'history' | 'settings';
/** Planning: days ahead, admin work. Live: today at the host stand. */
export type Mode = 'plan' | 'live';
/** Bookable area. Guests choose an area; the system picks the table. */
export type Zone = 'front' | 'back' | 'balcony' | 'room';

/** Minimum Spending the guest has paid. */
export interface Deposit { amt: number; method: string; at?: string }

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
  /** Paid Minimum Spending (null = not paid). */
  deposit: Deposit | null;
  /** Minimum Spending required for this booking (null = none set). */
  minSpend: number | null;
  diets: string[];
  spice: string | null;
  /** Set menus picked for an event-day booking (null = not an event booking). */
  menu: MenuPick[] | null;
  /** Deposit deadline (ISO time) of an online event booking; unpaid bookings without a slip are released after it. */
  payBy: string | null;
  /** When the guest sent a payment slip (null = none). */
  slipAt: string | null;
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
  zone?: Zone;
  /** Fewest guests this table takes on its own (default 2; seats for one guest use 1). */
  min?: number;
  /** Most guests when squeezed (default = seats). */
  max?: number;
  /** Tables with the same row can be joined side by side, in left-to-right order. */
  row?: string;
  /** Order within the join group, when position alone doesn't say which tables touch (e.g. a 2×2 block). */
  seq?: number;
  /** Preferred seat for guests coming alone. */
  solo?: boolean;
}

/** Guests allowed in house at once. Floor limits are optional (missing or 0 = no floor limit). */
export interface Capacity { total: number; floors: Record<string, number> }

export interface Layout { name: string; tables: Table[]; capacity: Capacity }

/** Party sizes up to `upTo` pay `weekday` / `holiday` (festival days). Larger parties contact the restaurant. */
export interface PriceTier { upTo: number; weekday: number; holiday: number }
export type MailEvent = 'created' | 'confirmed' | 'changed' | 'cancelled' | 'other';
/** A booking round on an event day, in minutes from midnight; `end` can pass midnight (1470 = 00:30). */
export interface Sitting { start: number; end: number }
/**
 * A set menu (course) on an event day, priced per guest (one per guest; paid in full when booking).
 * `sittings`: start times of the sittings that serve it; empty or missing = every sitting. `deposit` is no longer used.
 */
export interface SetMenu { id: string; name: string; detail: string; price: number; deposit: number; sittings?: number[] }
/** A set menu the guest picked: a copy of the menu at booking time, how many, and the area's seat surcharge per set (`extra`). */
export interface MenuPick { id: string; name: string; qty: number; price: number; deposit: number; extra?: number }
/**
 * A festival day: its date (YYYY-MM-DD), a name and notes for the team.
 * With sittings and set menus it is an event day: guests book a sitting, pick set menus and pay the deposit by PromptPay.
 */
export interface Holiday {
  date: string; name: string; detail: string;
  sittings?: Sitting[];
  menus?: SetMenu[];
  /** Minutes the guest has to pay the deposit before the booking is released. */
  payMin?: number;
  /** Hide the set menu photo albums from guests (they are shown by default). */
  hidePhotos?: boolean;
  /** Extra per guest for sitting in an area (e.g. Front Row +500). Missing = 0. */
  surcharge?: Partial<Record<Zone, number>>;
}

export interface Settings {
  pricing: Record<Zone, PriceTier[]>;
  /** Festival days that use the holiday price. */
  holidays: Holiday[];
  email: { enabled: boolean; events: Record<MailEvent, boolean>; toAdmin: boolean; toGuest: boolean; admins: string[] };
  /** Restaurant's PromptPay: phone number, national / tax ID or e-wallet ID, and the account name guests should see. */
  promptpay: { id: string; name: string };
  /** Days guests can book online: every day, only event days, or chosen weekdays (0 = Sunday). Event days are always open. */
  online: BookDays;
}
export interface BookDays { mode: 'all' | 'events' | 'week'; week: number[] }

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
  email: string;
  status: 'confirmed' | 'pending';
}

export interface GuestState {
  step: 1 | 2 | 3 | 4;
  pax: number;
  date: string;
  time: number | null;
  zone: Zone | null;
  occasion: string;
  first: string;
  last: string;
  cc: string;
  phone: string;
  email: string;
  contact: string;
  diets: string[];
  spice: string;
  note: string;
  agree: boolean;
  submitting: boolean;
  error: string | null;
  no: string;
  /** Minimum Spending of the confirmed booking. */
  minSpend: number | null;
  /** Event days: sets picked per menu id. */
  menus: Record<string, number>;
  /** Event days: the sitting's end (the booking's start is `time`). */
  end: number | null;
}

export interface AppState {
  /** null while the session check is in flight. */
  authed: boolean | null;
  /** Layouts and the first bookings window have loaded. */
  ready: boolean;
  /** A form submission is in flight. */
  busy: boolean;
  layouts: Record<string, Layout>;
  settings: Settings | null;
  dayLayout: Record<string, string>;
  bookings: Booking[];
  mode: Mode;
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

export type DispKind = 'pending' | 'cancelled' | 'noshow' | 'done' | 'over' | 'seated' | 'late' | 'needs' | 'partial' | 'confirmed';
export interface Disp { k: DispKind; label: string; c: string; bg: string }
