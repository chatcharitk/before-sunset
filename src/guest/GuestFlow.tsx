// Public booking flow (served at /book). Talks only to the public API; never sees other guests' data.
// Wording comes from ./i18n (Thai, English, Chinese); stored values stay in Thai for the staff.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { BookDays, GuestState, Zone } from '../types';
import { api, type GuestArea, type GuestAreas, type GuestEvent, type GuestMe, type MyBooking, type Slot } from '../api';
import PayPanel from './PayPanel';
import MyBookings from './MyBookings';
import ViewTabs from './ViewTabs';
import { C, MONO, chip } from '../lib/constants';
import { GUEST_DAYS, GUEST_LEAD_MIN, GUEST_MAX_PAX, GUEST_SLOTS, STAY, ZONES, ZONE_COLOR, bookableDay, menuTotal, menusFor } from '../../shared/rules';
import { DIET_OPTIONS, EVENT_TERMS, EVENT_TERMS_EN, EVENT_TERMS_ZH, VENUE, ZONE_PHOTOS } from '../../shared/venue';
import { photoUrl } from '../lib/image';
import { addD, clock, hm } from '../lib/time';
import MonthCalendar from '../components/MonthCalendar';
import VenueArt from './VenueArt';
import { errText, useLang, type Dict } from './i18n';
import LangSwitch from './LangSwitch';

/** Country calling codes for the picker: Thailand first, then neighbours and the most common visitors, then A–Z. */
const COUNTRIES: [iso: string, name: string, code: string][] = [
  ['TH', 'ไทย · Thailand', '+66'],
  ['CN', '中国 · China', '+86'], ['JP', 'Japan', '+81'], ['KR', 'South Korea', '+82'], ['SG', 'Singapore', '+65'], ['MY', 'Malaysia', '+60'],
  ['HK', '香港 · Hong Kong', '+852'], ['TW', '台灣 · Taiwan', '+886'], ['VN', 'Vietnam', '+84'], ['ID', 'Indonesia', '+62'], ['PH', 'Philippines', '+63'],
  ['LA', 'Laos', '+856'], ['KH', 'Cambodia', '+855'], ['MM', 'Myanmar', '+95'], ['IN', 'India', '+91'],
  ['US', 'United States', '+1'], ['GB', 'United Kingdom', '+44'], ['AU', 'Australia', '+61'],
  ['AE', 'United Arab Emirates', '+971'], ['AT', 'Austria', '+43'], ['BE', 'Belgium', '+32'], ['BR', 'Brazil', '+55'], ['CA', 'Canada', '+1'],
  ['CH', 'Switzerland', '+41'], ['CZ', 'Czechia', '+420'], ['DE', 'Germany', '+49'], ['DK', 'Denmark', '+45'], ['ES', 'Spain', '+34'],
  ['FI', 'Finland', '+358'], ['FR', 'France', '+33'], ['GR', 'Greece', '+30'], ['IE', 'Ireland', '+353'], ['IL', 'Israel', '+972'],
  ['IT', 'Italy', '+39'], ['MO', '澳門 · Macau', '+853'], ['MX', 'Mexico', '+52'], ['NL', 'Netherlands', '+31'], ['NO', 'Norway', '+47'],
  ['NZ', 'New Zealand', '+64'], ['PL', 'Poland', '+48'], ['PT', 'Portugal', '+351'], ['QA', 'Qatar', '+974'], ['RU', 'Russia', '+7'],
  ['SA', 'Saudi Arabia', '+966'], ['SE', 'Sweden', '+46'], ['TR', 'Türkiye', '+90'], ['ZA', 'South Africa', '+27'],
];
/** Flag emoji from a two-letter country code. */
const flag = (iso: string) => String.fromCodePoint(...[...iso].map(c => 0x1f1e6 + c.charCodeAt(0) - 65));
const CONTACTS = ['LINE', 'WhatsApp', 'Email', 'Facebook'];
const STEPS: GuestState['step'][] = [1, 2, 3, 4];

const input: CSSProperties = { minHeight: 48, border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 12, padding: '0 14px', fontSize: 15, color: C.ink, width: '100%' };
const lbl: CSSProperties = { display: 'grid', gap: 6, fontSize: 13, fontWeight: 500 };
const h = { fontSize: 14, fontWeight: 600 } as const;
const round = { width: 44, height: 44, borderRadius: 22, border: `1px solid ${C.line2}`, background: '#FFFFFF', fontSize: 18, cursor: 'pointer' } as const;
const outlineBtn = { minHeight: 48, border: `1px solid ${C.line2}`, borderRadius: 12, background: '#FFFFFF', fontSize: 14, cursor: 'pointer', color: C.ink, display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' } as const;
const baht = (n: number) => '฿' + n.toLocaleString('en-US');

/** Today is bookable only while some slot is still ahead of the online lead time. */
const todayOpen = () => GUEST_SLOTS.some(t => t > clock.now + GUEST_LEAD_MIN);
const firstDay = () => (todayOpen() ? clock.today : addD(clock.today, 1));

/** A fresh booking, prefilled with the signed-in guest's details from last time. */
export const blankG = (me?: GuestMe): GuestState => ({ step: 1, pax: 2, date: firstDay(), time: null, zone: null, occasion: 'ไม่มี',
  first: me?.first || (me?.via === 'line' ? '' : me?.name || ''), last: me?.last || '', cc: me?.cc || '+66', phone: me?.phone || '', email: me?.email || '',
  contact: me?.via === 'email' ? 'Email' : 'LINE', diets: [], spice: '', note: '', agree: false, submitting: false, error: null, no: '', minSpend: null, menus: {}, end: null });

/** Chip choices: `items` are the stored (Thai) values, `label` words them in the guest's language. */
function Chips({ items, label, active, onPick }: { items: string[]; label: (v: string) => string; active: (v: string) => boolean; onPick: (v: string) => void }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {items.map(z => {
        const c = chip(active(z));
        return <button key={z} type="button" onClick={() => onPick(z)} style={{ minHeight: 44, padding: '0 14px', borderRadius: 22, fontSize: 13, cursor: 'pointer', border: `1px solid ${c.borderColor}`, background: c.background, color: c.color, whiteSpace: 'nowrap' }}>{label(z)}</button>;
      })}
    </div>
  );
}

const Section = ({ children }: { children: ReactNode }) => <div style={{ display: 'grid', gap: 8 }}>{children}</div>;

/** .ics file for "add to calendar" (times converted from Bangkok to UTC). */
function downloadIcs(t: Dict, no: string, date: string, time: number, pax: number, end = time + STAY) {
  const [y, m, d] = date.split('-').map(Number);
  const fmt = (min: number) => new Date(Date.UTC(y, m - 1, d, 0, min - 7 * 60)).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Before Sunset//Booking//TH', 'BEGIN:VEVENT', `UID:${no}@beforesunset`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`, `DTSTART:${fmt(time)}`, `DTEND:${fmt(end)}`,
    `SUMMARY:${t.icsSummary(VENUE.name, pax)}`, `DESCRIPTION:${t.icsNo(no)}`, `LOCATION:${(VENUE.address || VENUE.name).replace(/,/g, '\\,')}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  a.download = `${no}.ics`; a.click(); URL.revokeObjectURL(a.href);
}

/** Full-screen photos of the view from an area; swipe sideways between them. */
/** Full-screen photos, swiped sideways: an area's view (`zone`) or a set menu album (`menu`). */
function ViewPhotos({ zone, menu, t, onClose }: { zone?: Zone; menu?: { name: string; photos: string[]; start: number }; t: Dict; onClose: () => void }) {
  const photos = menu ? menu.photos.map(photoUrl) : ZONE_PHOTOS[zone!];
  const title = menu ? menu.name : t.viewOf(t.zoneName[zone!]);
  const [i, setI] = useState(menu?.start ?? 0);
  const strip = useRef<HTMLDivElement>(null);
  // Album opened at a given photo: jump there before the first paint.
  useEffect(() => { const el = strip.current; if (el && menu?.start) el.scrollLeft = menu.start * el.clientWidth; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const goTo = (j: number) => { const el = strip.current; if (el) el.scrollTo({ left: Math.max(0, Math.min(photos.length - 1, j)) * el.clientWidth, behavior: 'smooth' }); };
  const at = useRef(0); at.current = i;
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') goTo(at.current + 1);
      else if (e.key === 'ArrowLeft') goTo(at.current - 1);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={title} onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(16,15,13,.94)', display: 'flex', flexDirection: 'column', color: '#FFFFFF' }}>
      <div onClick={e => e.stopPropagation()} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px', paddingTop: 'calc(14px + env(safe-area-inset-top))' }}>
        {zone && <span style={{ width: 10, height: 10, borderRadius: 5, background: ZONE_COLOR[zone] }} />}
        <span style={{ flex: 1, fontSize: 15, fontWeight: 600 }}>{title}{menu && photos.length > 1 ? ` · ${i + 1}/${photos.length}` : ''}</span>
        <button type="button" onClick={onClose} aria-label={t.close} style={{ width: 40, height: 40, borderRadius: 20, border: 0, background: 'rgba(255,255,255,.14)', color: '#FFFFFF', fontSize: 20, cursor: 'pointer' }}>×</button>
      </div>
      {photos.length ? (
        <>
          <div style={{ flex: 1, minHeight: 0, position: 'relative', display: 'flex' }}>
          <div ref={strip} onClick={e => e.stopPropagation()} onScroll={e => { const el = e.currentTarget; setI(Math.round(el.scrollLeft / el.clientWidth)); }}
            style={{ flex: 1, minWidth: 0, display: 'flex', overflowX: 'auto', scrollSnapType: 'x mandatory', scrollbarWidth: 'none' }}>
            {photos.map(src => (
              <div key={src} style={{ flex: '0 0 100%', scrollSnapAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 12px' }}>
                <img src={src} alt={title} draggable={false} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: 10 }} />
              </div>
            ))}
          </div>
          {photos.length > 1 && ([-1, 1] as const).map(d => {
            const off = d < 0 ? i === 0 : i === photos.length - 1;
            return <button key={d} type="button" aria-label={d < 0 ? t.prevPhoto : t.nextPhoto} disabled={off} onClick={e => { e.stopPropagation(); goTo(i + d); }}
              style={{ position: 'absolute', top: '50%', [d < 0 ? 'left' : 'right']: 18, transform: 'translateY(-50%)', width: 40, height: 40, borderRadius: 20, border: 0, background: 'rgba(16,15,13,.55)', color: '#FFFFFF', fontSize: 22, lineHeight: 1, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: off ? 0 : 1, pointerEvents: off ? 'none' : 'auto', transition: 'opacity .2s' }}>{d < 0 ? '‹' : '›'}</button>;
          })}
          </div>
          {photos.length > 1 && <div style={{ display: 'flex', justifyContent: 'center', gap: 6, padding: '14px 0 calc(18px + env(safe-area-inset-bottom))' }}>
            {photos.map((p, j) => <span key={p} style={{ width: 7, height: 7, borderRadius: 4, background: j === i ? '#FFFFFF' : 'rgba(255,255,255,.35)' }} />)}
          </div>}
        </>
      ) : (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 420, aspectRatio: '4 / 3', borderRadius: 16, background: 'linear-gradient(180deg,#F2B880 0%,#E58F6B 45%,#7E6A8F 100%)', display: 'grid', alignContent: 'end', padding: 20, gap: 6, textAlign: 'left' }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{title}</span>
            <span style={{ fontSize: 13, opacity: 0.9, lineHeight: 1.5 }}>{t.photoSoon}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default function GuestFlow({ me, onSignOut, onExpired }: { me: GuestMe; onSignOut: () => void; onExpired: () => void }) {
  const [lang, t] = useLang();
  const [g, setGState] = useState<GuestState>(() => blankG(me));
  const setG = <K extends keyof GuestState>(k: K, v: GuestState[K]) => setGState(x => ({ ...x, [k]: v }));
  const [slots, setSlots] = useState<Slot[] | null>(null);
  /** False when no area can ever seat this many online (the guest is asked to contact the restaurant). */
  const [fits, setFits] = useState(true);
  /** Event day (sittings and set menus) for the chosen date, or null. */
  const [ev, setEv] = useState<GuestEvent | null>(null);
  /** Upcoming event days, for the banner on step 1. */
  const [events, setEvents] = useState<{ date: string; name: string }[]>([]);
  /** Days the restaurant opened for online booking (event days are always open). Null until loaded. */
  const [days, setDays] = useState<BookDays | null>(null);
  /** Largest party any area takes online (the areas' maximums in Settings). */
  const [maxPax, setMaxPax] = useState(8);
  const closedDay = (d: string, list = events, rule = days) => !!rule && !bookableDay(rule, d, list.some(e => e.date === d));
  /** Open days in the booking window, in order. */
  const openDays = (list = events, rule = days) => Array.from({ length: GUEST_DAYS }, (_, i) => addD(clock.today, i)).filter(d => d >= firstDay() && !closedDay(d, list, rule));
  useEffect(() => {
    api.publicConfig().then(c => {
      const list = c.events || [], rule = c.days || { mode: 'all' as const, week: [0, 1, 2, 3, 4, 5, 6] };
      setEvents(list); setDays(rule);
      if (c.maxPax) { const m = Math.min(GUEST_MAX_PAX, c.maxPax); setMaxPax(m); setGState(x => (x.pax > m ? { ...x, pax: m, time: null, end: null } : x)); }
      // Today isn't open: start on the first day that is (e.g. the next event day).
      const first = openDays(list, rule)[0];
      if (first) setGState(x => (x.step === 1 && closedDay(x.date, list, rule) ? { ...x, date: first, time: null, end: null, menus: {} } : x));
    }).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [info, setInfo] = useState<GuestAreas | null>(null);
  /** Area the plan is zoomed to (can be a full one, just to look); `seq` re-centres on a repeat tap. */
  const [focus, setFocusS] = useState<{ z: Zone | null; seq: number }>({ z: null, seq: 0 });
  const setFocus = (z: Zone | null) => setFocusS(f => ({ z, seq: f.seq + 1 }));
  const [photos, setPhotos] = useState<Zone | null>(null);
  // Set menu photos: which menus show their strip, and the album open full screen.
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const [album, setAlbum] = useState<{ name: string; photos: string[]; start: number } | null>(null);
  // Event bookings: the terms sheet shown after "Send booking", and whether the guest ticked "I accept".
  const [terms, setTerms] = useState(false);
  const [termsOk, setTermsOk] = useState(false);
  /** The guest sent the payment slip for the booking just made: show the "done" page. */
  const [slipDone, setSlipDone] = useState(false);
  useEffect(() => { setSlipDone(false); }, [g.no]);
  /** The scrolling page body: back to the top when the step changes or the slip is sent. */
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { body.current?.scrollTo({ top: 0 }); }, [g.step, slipDone]);
  const [heroOk, setHeroOk] = useState(true);
  const [honeypot, setHoneypot] = useState('');
  /** Country picked for the phone number (two share +1, so the code alone isn't enough). */
  const [iso, setIso] = useState(() => (me.cc && me.cc !== '+66' ? COUNTRIES.find(c => c[2] === me.cc)?.[0] : undefined) || 'TH');
  /** Last error from the server, worded on render so it follows the language switch. */
  const [err, setErr] = useState<{ code?: string; message: string } | null>(null);
  /** "My bookings" list instead of the booking steps. */
  // Opens straight on "My bookings" from /book?view=mine (e.g. a LINE rich menu button), also after signing in on the way.
  const [view, setView] = useState<'book' | 'mine'>(() => {
    let mine = new URLSearchParams(location.search).get('view') === 'mine';
    try { mine ||= sessionStorage.getItem('bs-view') === 'mine'; sessionStorage.removeItem('bs-view'); } catch { /* no storage */ }
    return mine ? 'mine' : 'book';
  });
  /** The guest's own booking being changed (the steps then save over it instead of booking anew). */
  const [editing, setEditing] = useState<MyBooking | null>(null);
  const excl = editing?.no || '';
  /** Upcoming bookings, for the count on the "My bookings" button. */
  const [upcoming, setUpcoming] = useState<number | null>(null);
  useEffect(() => {
    if (view !== 'book') return;
    api.myBookings().then(r => setUpcoming(r.bookings.filter(b => (b.status === 'pending' || b.status === 'confirmed') && b.date >= clock.today).length)).catch(() => setUpcoming(null));
  }, [view, g.no]);
  const startEdit = (b: MyBooking) => {
    const sp = b.name.indexOf(' ');
    setEditing(b); setErr(null);
    setIso((b.cc && b.cc !== '+66' ? COUNTRIES.find(c => c[2] === b.cc)?.[0] : undefined) || 'TH');
    setGState({ ...blankG(me), pax: b.pax, date: b.date, time: b.time, zone: b.zone, first: sp > 0 ? b.name.slice(0, sp) : b.name, last: sp > 0 ? b.name.slice(sp + 1) : '',
      cc: b.cc, phone: b.phone, email: b.email, contact: b.contact, diets: b.diets, spice: b.spice, note: b.note });
    setView('book');
  };
  const stopEdit = () => { setEditing(null); setErr(null); setGState(blankG(me)); setView('mine'); };

  useEffect(() => {
    let cancelled = false;
    setSlots(null);
    api.availability(g.date, g.pax, excl).then(r => { if (!cancelled) { setSlots(r.slots); setFits(r.fits !== false); setEv(r.event); } })
      .catch(() => { if (!cancelled) { setSlots([]); setFits(true); setEv(null); } });
    return () => { cancelled = true; };
  }, [g.date, g.pax, excl]);

  const loadTables = () => {
    if (g.time == null) return;
    setInfo(null);
    api.guestAreas(g.date, g.time, g.pax, excl).then(setInfo).catch(e => setErr(e as Error));
  };
  useEffect(() => { if (g.step === 2) loadTables(); }, [g.step, g.date, g.time, g.pax]); // eslint-disable-line react-hooks/exhaustive-deps

  const avail = slots ? (ev ? ev.sittings : slots).filter(s => s.ok).length : 0;
  /** Event day: the sets picked (with prices), how many are still to choose, and the deposit. */
  /** Event day: the set menus the chosen sitting serves; with a single course, every guest gets it. */
  const served = ev ? menusFor(ev.menus, g.time) : [];
  const single = served.length === 1;
  /** Seat surcharge per guest for the chosen area (e.g. Front Row +500). */
  const extra = ev && g.zone ? ev.surcharge?.[g.zone] || 0 : 0;
  const picks = (single ? [{ ...served[0], qty: g.pax }] : served.filter(m => g.menus[m.id] > 0).map(m => ({ ...m, qty: g.menus[m.id] }))).map(m => ({ ...m, extra }));
  const setsLeft = g.pax - picks.reduce((a, m) => a + m.qty, 0);
  // Event days: guests pay the set menus in full when booking.
  const deposit = ev ? menuTotal(picks) : 0;
  const setQty = (id: string, d: number) => setGState(x => ({ ...x, menus: { ...x.menus, [id]: Math.max(0, (x.menus[id] || 0) + d) } }));
  const end = g.end ?? (g.time != null ? g.time + STAY : null);
  const when = `${t.fmtD(g.date)} · ${g.time != null ? (ev && end != null ? `${hm(g.time)}–${hm(end)}` : hm(g.time)) : '—'}`;
  const fullName = (g.first + ' ' + g.last).trim();
  const zone = g.zone;
  const area = zone && info ? info.areas.find(a => a.zone === zone) : undefined;
  /** Minimum Spending to show (0 / unknown = none). */
  const price = area?.price ? area.price : null;
  const pickArea = (z: Zone) => {
    setFocus(z);
    if (info?.areas.find(a => a.zone === z)?.ok) setG('zone', z);
  };
  /** Full sentence on why an area can't take this party. */
  const whyLong = (a: GuestArea) => a.why === 'max' ? t.whyLong.max(a.max) : a.why === 'min' ? t.whyLong.min(a.min) : a.why === 'size' ? t.whyLong.size(g.pax) : t.whyLong.full(g.pax);
  const go = (step: GuestState['step'], extra: Partial<GuestState> = {}) => { setErr(null); setGState(x => ({ ...x, ...extra, step })); };

  const submit = async (agree = g.agree) => {
    setErr(null); setTerms(false);
    setGState(x => ({ ...x, submitting: true }));
    try {
      const body = { date: g.date, time: g.time, pax: g.pax, zone: g.zone, first: g.first, last: g.last, cc: g.cc, phone: g.phone, email: g.email,
        contact: g.contact, occasion: g.occasion, diets: g.diets, spice: g.spice, note: g.note, agree, website: honeypot,
        ...(ev ? { menus: picks.map(m => ({ id: m.id, qty: m.qty })) } : {}) };
      const r = editing ? await api.changeMine(editing.no, body) : await api.guestBook(body);
      setGState(x => ({ ...x, step: 4, no: r.no, minSpend: r.status === 'pending' ? r.minSpend : null, submitting: false }));
    } catch (e) {
      const ex = e as { status?: number; code?: string; message: string };
      if (ex.status === 401) { onExpired(); return; } // signed out meanwhile: back to the sign-in page
      setErr(ex);
      // Area filled up meanwhile: send the guest back to pick again.
      setGState(x => (ex.status === 409 ? { ...x, step: 2, zone: null, submitting: false } : { ...x, submitting: false }));
    }
  };

  // Email is optional; when typed it must look like an address.
  const emailOk = !g.email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g.email.trim());
  const v3 = !!g.first.trim() && g.phone.replace(/\D/g, '').length >= 6 && emailOk && (ev ? setsLeft === 0 : g.agree);
  let btn = { label: t.nextZone, on: g.time != null, act: () => { setFocusS({ z: editing ? g.zone : null, seq: 0 }); go(2, editing ? {} : { zone: null }); } };
  if (g.step === 2) btn = { label: zone ? t.nextBook(t.zoneName[zone]) : t.chooseZone, on: !!area?.ok, act: () => go(3) };
  if (g.step === 3) btn = { label: g.submitting ? t.sending : editing ? t.mine.save : t.send, on: v3 && !g.submitting, act: () => { if (ev && !editing) { setTermsOk(false); setTerms(true); } else void submit(); } };
  if (g.step === 4) btn = editing
    ? { label: t.mine.back, on: true, act: () => { setEditing(null); setGState(blankG(me)); setView('mine'); } }
    : { label: t.again, on: true, act: () => { setErr(null); setGState(blankG({ ...me, first: g.first, last: g.last, cc: g.cc, phone: g.phone })); } };

  const zoneText = zone ? t.zoneName[zone] : '';
  const confirmRows: [string, string][] = [[t.rowNo, g.no], [t.rowStatus, g.minSpend != null ? (ev ? t.ev.reserved : t.statusPending) : t.statusOk], [t.rowDate, t.fmtD(g.date)],
    [t.rowTime, (g.time != null && end != null ? `${hm(g.time)}–${hm(end)}` : '') + (ev ? '' : ' · ' + t.hold)], [t.rowPax, t.pax(g.pax)], [t.rowZone, zoneText], [t.rowName, fullName],
    ...(ev ? [[t.ev.rowMenu, picks.map(m => `${m.name} ×${m.qty}`).join(', ')], [t.ev.rowDeposit, deposit ? baht(deposit) : t.ev.noDeposit]] as [string, string][] : [])];
  const back = g.step === 2 || g.step === 3;
  /** A new event booking that still has to be paid: step 4 shows only the payment. */
  const payStep = !!ev && !!g.minSpend && !editing;
  /** Amber note asking the guest to contact the restaurant's admin (with the LINE button once the restaurant's link is set). */
  const adminNote = (text: string) => (
    <div role="status" style={{ display: 'grid', gap: 10, fontSize: 13, color: '#6B4A12', background: '#FBF0DC', border: '1px solid #EBD3A6', borderRadius: 12, padding: '12px 14px', lineHeight: 1.6 }}>
      <span>{text}</span>
      {VENUE.line && <a href={VENUE.line} target="_blank" rel="noopener noreferrer" style={{ ...outlineBtn, minHeight: 42, background: '#06C755', borderColor: '#06C755', color: '#FFFFFF', fontWeight: 600 }}>{t.contactAdmin}</a>}
    </div>
  );

  /** Switch between booking a new table and "My bookings"; leaving a finished booking starts a fresh one. */
  const pickView = (v: 'book' | 'mine') => {
    if (g.step === 4 || v === 'book') { setErr(null); setGState(x => (x.step === 4 ? blankG({ ...me, first: x.first, last: x.last, cc: x.cc, phone: x.phone }) : x)); }
    setView(v);
  };
  const tabs = <ViewTabs view={view} count={upcoming} onPick={pickView} t={t} />;

  if (view === 'mine') return <MyBookings tabs={tabs} onBack={() => pickView('book')} onChange={startEdit} onExpired={onExpired} />;

  return (
    <>
      <div style={{ flex: 'none', display: 'grid', gap: 10, padding: '12px 20px', borderBottom: `1px solid ${C.grid}` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 32 }}>
          {back && (
            <button onClick={() => go((g.step - 1) as GuestState['step'])} aria-label={t.back} style={{ width: 32, height: 32, borderRadius: 16, border: `1px solid ${C.line2}`, background: '#FFFFFF', cursor: 'pointer', fontSize: 15, flex: 'none' }}>‹</button>
          )}
          <div style={{ display: 'grid', lineHeight: 1.25, minWidth: 0 }}>
            <span style={{ fontSize: 15, fontWeight: 600 }}>{VENUE.name}</span>
          </div>
          <LangSwitch />
        </div>
        {!editing && (g.step === 1 || g.step === 4) && tabs}
        <div style={{ display: 'grid', gap: 6 }}>
          <div style={{ display: 'flex', gap: 4 }}>{STEPS.map(i => <span key={i} style={{ flex: 1, height: 3, borderRadius: 2, background: i <= g.step ? C.accent : C.line }} />)}</div>
          <span style={{ fontSize: 12, color: C.muted }}>{t.stepOf(STEPS.indexOf(g.step) + 1, STEPS.length, t.steps[g.step])}</span>
        </div>
        {editing && g.step !== 4 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#FBF0DC', border: '1px solid #EBD3A6', borderRadius: 10, padding: '7px 10px', fontSize: 12, color: '#6B4A12' }}>
            <span style={{ flex: 1, minWidth: 0, fontWeight: 600 }}>✎ {t.mine.editing(editing.no)}</span>
            <button type="button" onClick={stopEdit} style={{ flex: 'none', border: `1px solid #E2C48E`, background: '#FFFFFF', borderRadius: 14, padding: '4px 10px', fontSize: 12, cursor: 'pointer', color: '#6B4A12' }}>{t.mine.stopEdit}</button>
          </div>
        )}
      </div>

      <div ref={body} style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: '16px 20px calc(20px + env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 20 }}>
        {err && <div role="alert" style={{ background: '#F6DEDB', color: C.danger, borderRadius: 12, padding: '12px 14px', fontSize: 13, lineHeight: 1.5 }}>{errText(t, lang, err)}</div>}

        {g.step === 1 && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: C.bg, borderRadius: 12, padding: '8px 12px' }}>
              {me.picture
                ? <img src={me.picture} alt="" style={{ width: 32, height: 32, borderRadius: 16, objectFit: 'cover', flex: 'none' }} />
                : <span style={{ width: 32, height: 32, borderRadius: 16, flex: 'none', background: me.via === 'line' ? '#06C755' : C.ink, color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 600 }}>{(me.name || me.email || '?').slice(0, 1).toUpperCase()}</span>}
              <span style={{ flex: 1, minWidth: 0, display: 'grid', lineHeight: 1.3 }}>
                <span style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.auth.hello(me.name || me.email || '')}</span>
                <span style={{ fontSize: 11, color: C.muted }}>{t.auth.via(me.via === 'line' ? 'LINE' : t.email)}</span>
              </span>
              <button type="button" onClick={onSignOut} style={{ flex: 'none', border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 16, padding: '6px 12px', fontSize: 12, cursor: 'pointer', color: C.ink }}>{t.auth.logout}</button>
            </div>
            {heroOk
              ? <img src="/hero.jpg" alt={t.heroAlt} onError={() => setHeroOk(false)} style={{ height: 150, flex: 'none', width: '100%', objectFit: 'cover', borderRadius: 16 }} />
              : <div style={{ height: 150, flex: 'none', borderRadius: 16, background: 'repeating-linear-gradient(135deg,#ECEAE5 0 10px,#F4F3F0 10px 20px)' }} />}
            <div style={{ display: 'grid', gap: 4 }}>
              <h1 style={{ margin: 0, fontWeight: 600, fontSize: 24, lineHeight: 1.2 }}>{t.bookHead}</h1>
            </div>
            {!editing && events.filter(x => x.date !== g.date).map(x => (
              <button key={x.date} type="button" onClick={() => setGState(s0 => ({ ...s0, date: x.date, time: null, end: null, menus: {} }))}
                style={{ display: 'flex', alignItems: 'center', gap: 12, border: '1px solid #E2C48E', background: '#FBF0DC', borderRadius: 12, padding: '10px 14px', cursor: 'pointer', textAlign: 'left', color: '#6B4A12', marginTop: -6 }}>
                <span style={{ fontSize: 20 }}>★</span>
                <span style={{ flex: 1, display: 'grid', lineHeight: 1.35 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{x.name || t.ev.badge}</span>
                  <span style={{ fontSize: 12 }}>{t.fmtDLong(x.date)} · {t.ev.open}</span>
                </span>
                <span style={{ fontSize: 18 }}>›</span>
              </button>
            ))}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={h}>{t.guests}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <button onClick={() => setGState(x => ({ ...x, pax: Math.max(1, x.pax - 1), time: null, end: null }))} aria-label={t.less} style={round}>−</button>
                <span style={{ fontWeight: 600, fontSize: 22, minWidth: 24, textAlign: 'center' }}>{g.pax}</span>
                <button onClick={() => setGState(x => ({ ...x, pax: Math.min(maxPax, x.pax + 1), time: null, end: null }))} disabled={g.pax >= maxPax} aria-label={t.more} style={{ ...round, opacity: g.pax >= maxPax ? 0.35 : 1, cursor: g.pax >= maxPax ? 'not-allowed' : 'pointer' }}>+</button>
              </div>
            </div>
            {g.pax === 1 && <span style={{ fontSize: 12, color: '#6B4A12', background: '#FBF0DC', borderRadius: 10, padding: '10px 12px', marginTop: -10, lineHeight: 1.6 }}>{t.soloNote}</span>}
            {g.pax >= maxPax && <div style={{ marginTop: -10 }}>{adminNote(t.maxNote(maxPax))}</div>}
            <Section>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={h}>{t.date}</span>
                <span style={{ fontSize: 13, fontWeight: 600 }}>{t.fmtDLong(g.date)}</span>
              </div>
              {days && !openDays().length && adminNote(t.noDays)}
              <MonthCalendar large labels={t.cal} value={g.date} min={firstDay()} max={addD(clock.today, GUEST_DAYS - 1)} off={d => closedDay(d)}
                onChange={d => setGState(x => ({ ...x, date: d, time: null, end: null, menus: {} }))} />
            </Section>
            {ev ? (
              <Section>
                <div style={{ display: 'grid', gap: 6, background: '#FBF0DC', border: '1px solid #EBD3A6', borderRadius: 12, padding: '12px 14px', color: '#6B4A12' }}>
                  <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.4 }}>★ {t.ev.badge}</span>
                  <span style={{ fontSize: 16, fontWeight: 600 }}>{ev.name}</span>
                  {ev.detail && <span style={{ fontSize: 13, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{ev.detail}</span>}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 4 }}>
                  <span style={h}>{t.ev.sittings} · {t.fmtD(g.date)}</span>
                  <span style={{ fontSize: 12, color: C.muted }}>{!slots ? t.loading : !fits ? '' : t.ev.sittingsFree(avail)}</span>
                </div>
                {editing ? adminNote(t.err.event) : slots && !fits ? adminNote(t.noFit(g.pax)) : (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    {ev.sittings.map((x, i) => {
                      const on = g.time === x.start, c = chip(on);
                      return (
                        <button key={x.start} onClick={() => x.ok && setGState(s0 => ({ ...s0, time: x.start, end: x.end, menus: {} }))} disabled={!x.ok} aria-pressed={on}
                          style={{ display: 'grid', gap: 2, minHeight: 64, border: `1px solid ${c.borderColor}`, borderRadius: 12, cursor: x.ok ? 'pointer' : 'not-allowed', background: c.background, color: c.color, opacity: x.ok ? 1 : 0.45, padding: '8px 10px' }}>
                          <span style={{ fontSize: 12 }}>{t.ev.round(i + 1)}</span>
                          <span style={{ fontFamily: MONO, fontSize: 16, fontWeight: 600, textDecoration: x.ok ? 'none' : 'line-through' }}>{hm(x.start)}–{hm(x.end)}</span>
                          {menusFor(ev.menus, x.start).length > 0 && <span style={{ fontSize: 11, lineHeight: 1.35 }}>{menusFor(ev.menus, x.start).map(m => m.name).join(' / ')} · {baht(Math.min(...menusFor(ev.menus, x.start).map(m => m.price)))}{t.ev.perSet}</span>}
                          {!x.ok && <span style={{ fontSize: 11 }}>{t.ev.full}</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
              </Section>
            ) : <Section>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={h}>{t.time} · {t.fmtD(g.date)}</span>
                <span style={{ fontSize: 12, color: C.muted }}>{!slots ? t.loading : !fits ? '' : avail ? t.slotsFree(avail) : g.date === clock.today ? t.closedToday : t.fullDay}</span>
              </div>
              {slots && !fits ? adminNote(t.noFit(g.pax)) : <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6 }}>
                {(slots || []).map(({ time: tm, ok }) => {
                  const c = chip(g.time === tm);
                  return (
                    <button key={tm} onClick={() => ok && setGState(s0 => ({ ...s0, time: tm, end: null }))} disabled={!ok}
                      style={{ minHeight: 44, border: `1px solid ${c.borderColor}`, borderRadius: 10, fontFamily: MONO, fontSize: 13, cursor: ok ? 'pointer' : 'not-allowed', background: c.background, color: c.color, opacity: ok ? 1 : 0.35, textDecoration: ok ? 'none' : 'line-through' }}>{hm(tm)}</button>
                  );
                })}
              </div>}
            </Section>}
          </>
        )}

        {g.step === 2 && (
          <>
            <div style={{ display: 'grid', gap: 4 }}>
              <span style={{ fontWeight: 600, fontSize: 24, lineHeight: 1.2 }}>{t.pickZone}</span>
              <span style={{ fontSize: 13, color: C.muted }}>{t.pax(g.pax)} · {when}{info?.holiday ? ' · ' + t.holiday : ''}</span>
            </div>
            {!info ? <span style={{ fontSize: 13, color: C.muted }}>{t.loadingPlan}</span> : (
              <>
                <VenueArt info={info} focus={focus.z} seq={focus.seq} picked={zone} onArea={pickArea} onWhole={() => setFocusS(f => ({ z: null, seq: f.seq }))} onPhotos={setPhotos}
                  labels={{ whole: t.whole, zoomIn: t.zoomIn, zoomOut: t.zoomOut, photos: t.seeView, zone: z => t.zoneName[z] }} />
                {(() => {
                  // Tapped an area that can't take this party: say why, and offer the areas that can.
                  const fa = focus.z ? info.areas.find(x => x.zone === focus.z) : undefined;
                  if (!fa || fa.ok) return null;
                  const alts = info.areas.filter(x => x.ok);
                  return (
                    <div role="status" style={{ marginTop: -10, display: 'grid', gap: 8, background: '#FBF0DC', border: '1px solid #EBD3A6', borderRadius: 12, padding: '12px 14px', color: '#6B4A12', fontSize: 13, lineHeight: 1.5 }}>
                      <span><b>{t.zoneName[fa.zone]}</b> · {whyLong(fa)}</span>
                      {alts.length ? (
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 12 }}>{t.alts(g.pax)}</span>
                          {alts.map(x => (
                            <button key={x.zone} type="button" onClick={() => pickArea(x.zone)}
                              style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 34, padding: '0 12px', borderRadius: 17, border: `1px solid ${ZONE_COLOR[x.zone]}`, background: '#FFFFFF', color: ZONE_COLOR[x.zone], fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                              <span style={{ width: 8, height: 8, borderRadius: 4, background: ZONE_COLOR[x.zone] }} />{t.zoneName[x.zone]}
                            </button>
                          ))}
                        </div>
                      ) : <span style={{ fontSize: 12 }}>{t.noAlts}</span>}
                    </div>
                  );
                })()}
                <span style={{ fontSize: 12, color: C.muted, lineHeight: 1.5, marginTop: -10 }}>{t.planHint}<br />{t.assignHint}</span>
                <div style={{ display: 'grid', gap: 8 }}>
                  {ZONES.map(z => {
                    const a = info.areas.find(x => x.zone === z)!, on = zone === z;
                    const why = a.why === 'max' ? t.why.max(a.max) : a.why === 'min' ? t.why.min(a.min) : a.why === 'size' ? t.why.size(g.pax) : a.why === 'full' ? t.why.full() : '';
                    return (
                      <button key={z} onClick={() => pickArea(z)} aria-pressed={on}
                        style={{ display: 'flex', gap: 12, alignItems: 'center', textAlign: 'left', borderStyle: 'solid', borderWidth: on ? 2 : 1, borderColor: on ? ZONE_COLOR[z] : C.line, borderRadius: 14, padding: on ? '11px 13px' : '12px 14px', cursor: 'pointer', color: C.ink, background: a.ok ? (on ? ZONE_COLOR[z] + '12' : '#FFFFFF') : C.bg }}>
                        <span style={{ flex: 'none', width: 10, alignSelf: 'stretch', borderRadius: 5, background: a.ok ? ZONE_COLOR[z] : '#C9C5BD' }} />
                        <span style={{ flex: 1, display: 'grid', gap: 3 }}>
                          <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
                            <span style={{ fontSize: 15, fontWeight: 600, color: a.ok ? C.ink : C.muted }}>{t.zoneName[z]}</span>
                            <span style={{ fontSize: 12, fontWeight: 600, color: a.ok ? C.teal : '#9A6A16', whiteSpace: 'nowrap' }}>{a.ok ? (on ? t.picked : t.free) : why}</span>
                          </span>
                          <span style={{ fontSize: 12, color: C.muted, lineHeight: 1.5 }}>{t.zoneInfo[z]}</span>
                          {!a.ok && <span style={{ fontSize: 12, color: '#9A6A16', lineHeight: 1.5 }}>ⓘ {whyLong(a)}</span>}
                          {a.ok && a.price ? <span style={{ fontSize: 12 }}>{t.minSpend} <b style={{ fontFamily: MONO }}>{baht(a.price)}</b></span> : null}
                          {ev && a.extra ? <span style={{ fontSize: 12, color: '#8A6212', fontWeight: 600 }}>{t.ev.seatExtraShort(baht(a.extra))}</span> : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </>
        )}

        {g.step === 3 && (
          <>
            <div style={{ display: 'grid', gap: 4 }}>
              <span style={{ fontWeight: 600, fontSize: 24, lineHeight: 1.2 }}>{t.details}</span>
              <span style={{ fontSize: 13, color: C.muted }}>{t.pax(g.pax)} · {when} · {zoneText}{price != null ? ` · ${t.minShort} ${baht(price)}` : ''}</span>
            </div>
            {ev && (
              <Section>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <span style={h}>{single ? t.ev.course : t.ev.menus}</span>
                  {!single && <span style={{ fontSize: 12, fontWeight: 600, color: setsLeft === 0 ? C.teal : setsLeft < 0 ? C.danger : '#9A6A16' }}>{t.ev.left(setsLeft)}</span>}
                </div>
                <span style={{ fontSize: 12, color: C.muted, marginTop: -4 }}>{single ? t.ev.courseNote(g.pax) : t.ev.menusNote(g.pax)}</span>
                {served.map(m => {
                  const q = single ? g.pax : g.menus[m.id] || 0;
                  return (
                    <div key={m.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', border: `${q ? 2 : 1}px solid ${q ? C.accent : C.line}`, borderRadius: 14, padding: q ? '11px 13px' : '12px 14px', background: '#FFFFFF' }}>
                      <span style={{ flex: 1, minWidth: 0, display: 'grid', gap: 3 }}>
                        <span style={{ fontSize: 15, fontWeight: 600 }}>{m.name}</span>
                        {m.detail && <span style={{ fontSize: 12, color: C.muted, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{m.detail}</span>}
                        <span style={{ fontSize: 13 }}><b style={{ fontFamily: MONO }}>{baht(m.price)}</b> <span style={{ color: C.muted }}>{t.ev.perSet}</span>{single ? <span style={{ color: C.muted }}> × {g.pax}</span> : null}</span>
                        {m.photos.length > 0 && (
                          <button type="button" onClick={() => setShown(x => ({ ...x, [m.id]: !x[m.id] }))} aria-expanded={!!shown[m.id]}
                            style={{ justifySelf: 'start', marginTop: 2, border: `1px solid ${C.line2}`, background: shown[m.id] ? C.bg : '#FFFFFF', color: C.ink, borderRadius: 16, padding: '5px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                            {shown[m.id] ? '▴ ' + t.ev.hidePhotos : '📷 ' + t.ev.photos(m.photos.length)}
                          </button>
                        )}
                      </span>
                      {!single && <span style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 8 }}>
                        <button type="button" onClick={() => setQty(m.id, -1)} disabled={!q} aria-label={`${t.less} ${m.name}`} style={{ ...round, width: 38, height: 38, opacity: q ? 1 : 0.35 }}>−</button>
                        <span style={{ fontWeight: 600, fontSize: 18, minWidth: 18, textAlign: 'center' }}>{q}</span>
                        <button type="button" onClick={() => setQty(m.id, 1)} disabled={setsLeft <= 0} aria-label={`${t.more} ${m.name}`} style={{ ...round, width: 38, height: 38, opacity: setsLeft > 0 ? 1 : 0.35 }}>+</button>
                      </span>}
                      {shown[m.id] && m.photos.length > 0 && (
                        <div style={{ flex: '1 0 100%', display: 'flex', gap: 8, overflowX: 'auto', scrollSnapType: 'x proximity', paddingBottom: 2 }}>
                          {m.photos.map((id, j) => (
                            <button key={id} type="button" onClick={() => setAlbum({ name: m.name, photos: m.photos, start: j })} aria-label={`${m.name} ${j + 1}/${m.photos.length}`}
                              style={{ flex: 'none', width: 132, height: 132, padding: 0, border: 0, borderRadius: 10, overflow: 'hidden', background: C.bg, cursor: 'zoom-in', scrollSnapAlign: 'start' }}>
                              <img src={photoUrl(id)} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
                {picks.length > 0 && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '4px 12px', background: C.bg, borderRadius: 12, padding: '12px 14px', fontSize: 13 }}>
                    {picks.flatMap(m => [<span key={m.id} style={{ color: C.muted }}>{m.name} × {m.qty}</span>, <span key={m.id + '$'} style={{ fontFamily: MONO }}>{baht(m.qty * m.price)}</span>])}
                    {extra > 0 && zone && <><span style={{ color: C.muted }}>{t.ev.seatExtra(t.zoneName[zone], baht(extra))} × {g.pax}</span><span style={{ fontFamily: MONO }}>{baht(extra * g.pax)}</span></>}
                    <span style={{ fontWeight: 600, borderTop: `1px solid ${C.line}`, paddingTop: 6, marginTop: 2 }}>{t.ev.deposit}</span><span style={{ fontFamily: MONO, fontWeight: 700, borderTop: `1px solid ${C.line}`, paddingTop: 6, marginTop: 2 }}>{deposit ? baht(deposit) : t.ev.noDeposit}</span>
                  </div>
                )}
                {deposit > 0 && <span style={{ fontSize: 12, color: '#5B3F86', lineHeight: 1.6 }}>{t.ev.payIn(ev.payMin)}</span>}
              </Section>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label style={lbl}>{t.first}<input value={g.first} onChange={e => setG('first', e.target.value)} autoComplete="given-name" maxLength={60} style={input} /></label>
              <label style={lbl}>{t.last}<input value={g.last} onChange={e => setG('last', e.target.value)} autoComplete="family-name" maxLength={60} style={input} /></label>
            </div>
            <div style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 500 }}>{t.mobile}</span>
              <div style={{ display: 'flex', gap: 6 }}>
                {/* The native picker (a scrolling wheel on phones) sits invisibly over a compact flag + code button. */}
                <label style={{ position: 'relative', flex: 'none', minHeight: 48, display: 'flex', alignItems: 'center', gap: 6, padding: '0 10px 0 12px', border: `1px solid ${C.line2}`, borderRadius: 12, background: C.bg, fontSize: 15, cursor: 'pointer' }}>
                  <span style={{ fontSize: 20, lineHeight: 1 }}>{flag(iso)}</span>
                  <span style={{ fontFamily: MONO }}>{g.cc}</span>
                  <span style={{ fontSize: 10, color: C.muted }}>▼</span>
                  <select value={iso} aria-label={t.country} onChange={e => { const c = COUNTRIES.find(x => x[0] === e.target.value)!; setIso(c[0]); setG('cc', c[2]); }}
                    style={{ position: 'absolute', inset: 0, opacity: 0, width: '100%', height: '100%', cursor: 'pointer', fontSize: 16 }}>
                    {COUNTRIES.map(([i, n, c]) => <option key={i} value={i}>{flag(i)} {n} ({c})</option>)}
                  </select>
                </label>
                <input value={g.phone} onChange={e => setG('phone', e.target.value.replace(/[^\d\s-]/g, '').slice(0, 20))} inputMode="tel" autoComplete="tel-national" placeholder={iso === 'TH' ? '081 234 5678' : t.phonePh} style={{ ...input, fontFamily: MONO }} />
              </div>
            </div>
            <label style={lbl}><span>{t.email} <span style={{ color: C.muted, fontWeight: 400 }}>{t.emailNote}</span></span>
              <input value={g.email} onChange={e => setG('email', e.target.value)} type="email" autoComplete="email" maxLength={120} style={{ ...input, borderColor: g.email && !emailOk ? C.danger : C.line2 }} />
            </label>
            {/* Honeypot for bots: hidden from people, must stay empty. */}
            <input value={honeypot} onChange={e => setHoneypot(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" style={{ position: 'absolute', left: -9999, width: 1, height: 1, opacity: 0 }} />
            <Section>
              <span style={h}>{t.contactVia}</span>
              <Chips items={CONTACTS} label={v => t.contacts[v] ?? v} active={z => g.contact === z} onPick={z => setG('contact', z)} />
            </Section>
            <Section>
              <span style={h}>{t.diets}</span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {DIET_OPTIONS.map(z => {
                  const a = g.diets.includes(z);
                  return (
                    <button key={z} onClick={() => setG('diets', a ? g.diets.filter(x => x !== z) : [...g.diets, z])} aria-pressed={a}
                      style={{ minHeight: 44, padding: '0 14px', borderRadius: 22, fontSize: 13, cursor: 'pointer', border: `1px solid ${a ? C.teal : C.line2}`, background: a ? '#D3E6E2' : '#FFFFFF', color: a ? '#1E5E57' : C.ink, whiteSpace: 'nowrap' }}>{(a ? '✓ ' : '') + (t.dietOpts[z] ?? z)}</button>
                  );
                })}
              </div>
              <span style={{ fontSize: 12, color: C.muted, lineHeight: 1.6 }}>{t.halal}</span>
            </Section>
            <label style={lbl}>{t.requests}
              <textarea value={g.note} onChange={e => setG('note', e.target.value)} rows={3} maxLength={500} placeholder={t.requestsPh} style={{ border: `1px solid ${C.line2}`, background: '#FFFFFF', borderRadius: 12, padding: '12px 14px', fontSize: 15, resize: 'none', color: C.ink }} />
            </label>
            {!ev && <button onClick={() => setG('agree', !g.agree)} aria-pressed={g.agree}
              style={{ display: 'flex', gap: 12, alignItems: 'flex-start', textAlign: 'left', border: `1px solid ${C.line2}`, borderRadius: 12, background: C.bg, padding: 14, cursor: 'pointer', color: C.ink }}>
              <span style={{ flex: 'none', width: 22, height: 22, borderRadius: 6, border: `1.5px solid ${C.ink}`, background: g.agree ? C.ink : '#FFFFFF', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13 }}>{g.agree ? '✓' : ''}</span>
              <span style={{ fontSize: 13, lineHeight: 1.6 }}>
                {t.agree}
                <ul style={{ margin: '4px 0', paddingLeft: 18 }}>{t.terms.map(x => <li key={x}>{x}</li>)}</ul>
                {t.consent}
              </span>
            </button>}
          </>
        )}

        {g.step === 4 && slipDone && (
          <>
            <div style={{ display: 'grid', gap: 12, justifyItems: 'center', textAlign: 'center', paddingTop: 24 }}>
              <span style={{ width: 72, height: 72, borderRadius: 36, background: C.teal, color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 32 }}>✓</span>
              <span style={{ fontWeight: 600, fontSize: 26, lineHeight: 1.25 }}>{t.ev.doneHead}</span>
              <span style={{ fontSize: 14, color: C.muted, lineHeight: 1.7, maxWidth: 320 }}>{t.ev.doneNote}</span>
            </div>
            <div style={{ border: `1px solid ${C.line}`, borderRadius: 14, padding: '4px 16px' }}>
              {confirmRows.filter(([k]) => k !== t.rowStatus).map(([k, v]) => (
                <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '11px 0', borderBottom: `1px solid ${C.grid}`, fontSize: 13 }}>
                  <span style={{ color: C.muted, whiteSpace: 'nowrap' }}>{k}</span><span style={{ fontWeight: 500, textAlign: 'right' }}>{v}</span>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => pickView('mine')} style={{ border: 0, borderRadius: 14, minHeight: 52, fontSize: 15, fontWeight: 600, cursor: 'pointer', background: C.ink, color: '#FFFFFF' }}>{t.ev.mine}</button>
          </>
        )}
        {/* Event booking waiting for payment: only the payment, as two steps; the booking details fold away. */}
        {g.step === 4 && !slipDone && payStep && ev && (
          <>
            <div style={{ display: 'grid', gap: 8, justifyItems: 'center', textAlign: 'center', paddingTop: 4 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: '#1E5E57', background: '#E3EFEA', borderRadius: 20, padding: '4px 12px' }}>✓ {t.ev.held}</span>
              <span style={{ fontWeight: 600, fontSize: 24, lineHeight: 1.25 }}>{t.ev.payTitle}</span>
              <span style={{ fontSize: 12, color: C.muted, lineHeight: 1.6, maxWidth: 340 }}>{t.ev.payRule(ev.payMin)}</span>
            </div>
            <details style={{ border: `1px solid ${C.line}`, borderRadius: 14, padding: '0 16px' }}>
              <summary style={{ cursor: 'pointer', padding: '12px 0', fontSize: 13, display: 'grid', gap: 2, listStyle: 'none' }}>
                <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span style={{ fontWeight: 600 }}>{t.ev.details} · <span style={{ fontFamily: MONO }}>{g.no}</span></span><span style={{ color: C.muted }}>▾</span></span>
                <span style={{ color: C.muted }}>{t.fmtD(g.date)}{g.time != null && end != null ? ` · ${hm(g.time)}–${hm(end)}` : ''} · {t.pax(g.pax)}{zoneText ? ' · ' + zoneText : ''}</span>
              </summary>
              {confirmRows.filter(([k]) => k !== t.rowStatus && k !== t.rowNo).map(([k, v]) => (
                <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '10px 0', borderTop: `1px solid ${C.grid}`, fontSize: 13 }}>
                  <span style={{ color: C.muted, whiteSpace: 'nowrap' }}>{k}</span><span style={{ fontWeight: 500, textAlign: 'right' }}>{v}</span>
                </div>
              ))}
            </details>
            <PayPanel no={g.no} onExpired={onExpired} onChanged={() => setSlipDone(true)} />
          </>
        )}
        {g.step === 4 && !slipDone && !payStep && (
          <>
            <div style={{ display: 'grid', gap: 10, justifyItems: 'center', textAlign: 'center', paddingTop: 8 }}>
              <span style={{ width: 60, height: 60, borderRadius: 30, background: g.minSpend != null ? '#7A5BA6' : C.teal, color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26 }}>✓</span>
              <span style={{ fontWeight: 600, fontSize: 26, lineHeight: 1.2 }}>{editing ? t.mine.changedHead : g.minSpend != null ? (ev ? t.ev.reserved : t.reserved) : t.booked}</span>
              <span style={{ fontSize: 13, color: C.muted, lineHeight: 1.6 }}>{g.minSpend != null ? (ev ? t.ev.payIn(ev.payMin) : t.pendingNote) : t.seeYou(VENUE.name)}<br />{t.assigned(zoneText)}</span>
            </div>
            <div style={{ border: `1px solid ${C.line}`, borderRadius: 14, padding: '4px 16px' }}>
              {confirmRows.map(([k, v]) => (
                <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '11px 0', borderBottom: `1px solid ${C.grid}`, fontSize: 13 }}>
                  <span style={{ color: C.muted, whiteSpace: 'nowrap' }}>{k}</span><span style={{ fontWeight: 500, textAlign: 'right' }}>{v}</span>
                </div>
              ))}
            </div>
            {g.minSpend != null && !ev && (
              <div style={{ display: 'grid', gap: 8, background: '#EBE3F4', borderRadius: 14, padding: 16 }}>
                <span style={{ fontSize: 13, fontWeight: 600 }}>{t.pay} <span style={{ fontFamily: MONO }}>{baht(g.minSpend)}</span></span>
                <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 12px', fontSize: 13 }}>
                  <span style={{ color: C.muted }}>{t.bank}</span><span>{lang === 'th' ? VENUE.bank.bank : VENUE.bank.bankEn}{VENUE.bank.type ? ` · ${VENUE.bank.type}` : ''}</span>
                  <span style={{ color: C.muted }}>{t.accName}</span><span>{VENUE.bank.account}</span>
                  <span style={{ color: C.muted }}>{t.accNo}</span><span style={{ fontFamily: MONO, fontWeight: 600 }}>{VENUE.bank.no}</span>
                </div>
                <span style={{ fontSize: 12, lineHeight: 1.6 }}>{t.slip[0]} <b>{g.no}</b> {t.slip[1]}</span>
                {VENUE.line && <a href={VENUE.line} target="_blank" rel="noopener noreferrer" style={outlineBtn}>{t.sendSlip}</a>}
              </div>
            )}
            {!editing && <button type="button" onClick={() => { setGState(blankG({ ...me, first: g.first, last: g.last, cc: g.cc, phone: g.phone })); setView('mine'); }} style={{ ...outlineBtn, fontWeight: 600 }}>{t.mine.status}</button>}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button onClick={() => g.time != null && downloadIcs(t, g.no, g.date, g.time, g.pax, end ?? undefined)} style={outlineBtn}>{t.addCal}</button>
              {VENUE.maps ? <a href={VENUE.maps} target="_blank" rel="noopener noreferrer" style={outlineBtn}>{t.map}</a> : VENUE.line ? <a href={VENUE.line} target="_blank" rel="noopener noreferrer" style={outlineBtn}>{t.lineUs}</a> : null}
            </div>
            {(VENUE.address || VENUE.phone || VENUE.line) && (
              <div style={{ fontSize: 12, color: C.muted, lineHeight: 1.7, background: C.bg, borderRadius: 12, padding: 14 }}>
                {VENUE.address && <>{VENUE.address}<br /></>}
                {[VENUE.phone && <span key="t">{t.tel} <a href={VENUE.tel} style={{ color: C.ink }}>{VENUE.phone}</a></span>, VENUE.line && <a key="l" href={VENUE.line} target="_blank" rel="noopener noreferrer" style={{ color: C.ink }}>LINE</a>]
                  .filter(Boolean).flatMap((x, i) => (i ? [' · ', x] : [x]))}
              </div>
            )}
          </>
        )}
        {/* Summary and the next-step button at the end of the page (not pinned, so it never covers the content). */}
        {!(g.step === 4 && (payStep || slipDone)) && <div style={{ marginTop: 'auto', display: 'grid', gap: 8, paddingTop: 4 }}>
          {g.step !== 4 && (
            <div style={{ fontSize: 12, color: C.muted }}>{`${t.pax(g.pax)} · ${t.fmtD(g.date)}${g.time != null ? ' · ' + hm(g.time) : ''}${price != null && g.step > 1 ? ` · ${t.minShort} ` + baht(price) : ''}${deposit && g.step === 3 ? ` · ${t.ev.rowDeposit} ${baht(deposit)}` : ''}`}</div>
          )}
          <button onClick={() => btn.on && btn.act()} disabled={!btn.on}
            style={{ border: 0, borderRadius: 14, minHeight: 52, fontSize: 15, fontWeight: 600, cursor: btn.on ? 'pointer' : 'not-allowed', background: btn.on ? (g.step === 4 ? C.ink : C.accent) : C.disabled, color: '#FFFFFF' }}>{btn.label}</button>
        </div>}
      </div>

      {photos && <ViewPhotos zone={photos} t={t} onClose={() => setPhotos(null)} />}
      {album && <ViewPhotos menu={album} t={t} onClose={() => setAlbum(null)} />}
      {terms && ev && (
        <div role="dialog" aria-modal="true" aria-label={t.ev.termsHead} onClick={() => setTerms(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(16,15,13,.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, maxHeight: '88dvh', display: 'flex', flexDirection: 'column', background: '#FFFFFF', borderRadius: '18px 18px 0 0', paddingBottom: 'env(safe-area-inset-bottom)' }}>
            <div style={{ flex: 'none', display: 'grid', gap: 4, padding: '18px 20px 10px' }}>
              <span style={{ fontSize: 19, fontWeight: 700 }}>{t.ev.termsHead}</span>
              <span style={{ fontSize: 12, color: C.muted }}>{ev.name} · {t.fmtD(g.date)}{g.time != null && end != null ? ` · ${hm(g.time)}–${hm(end)}` : ''} · {t.ev.rowDeposit} {deposit ? baht(deposit) : t.ev.noDeposit}</span>
            </div>
            <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '4px 20px 12px', fontSize: 13, lineHeight: 1.65 }}>
              <span style={{ color: C.muted }}>{t.ev.termsIntro}</span>
              <ol style={{ margin: '8px 0 0', paddingLeft: 20, display: 'grid', gap: 6 }}>
                {(lang === 'th' ? EVENT_TERMS : lang === 'zh' ? EVENT_TERMS_ZH : EVENT_TERMS_EN)(ev.payMin).map((x, j) => (
                  <li key={j} style={j === 2 ? { fontWeight: 700, color: C.danger } : undefined}>{x}</li>
                ))}
              </ol>
              <p style={{ margin: '10px 0 0', color: C.muted }}>{t.halal}</p>
            </div>
            <div style={{ flex: 'none', display: 'grid', gap: 10, padding: '12px 20px 16px', borderTop: `1px solid ${C.grid}` }}>
              <button type="button" onClick={() => setTermsOk(x => !x)} aria-pressed={termsOk}
                style={{ display: 'flex', gap: 12, alignItems: 'flex-start', textAlign: 'left', border: `1px solid ${termsOk ? C.ink : C.line2}`, borderRadius: 12, background: C.bg, padding: 12, cursor: 'pointer', color: C.ink }}>
                <span style={{ flex: 'none', width: 22, height: 22, borderRadius: 6, border: `1.5px solid ${C.ink}`, background: termsOk ? C.ink : '#FFFFFF', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13 }}>{termsOk ? '✓' : ''}</span>
                <span style={{ fontSize: 13, lineHeight: 1.6 }}><b>{t.ev.termsAccept}</b> {t.consent}</span>
              </button>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 8 }}>
                <button type="button" onClick={() => setTerms(false)} style={{ minHeight: 50, borderRadius: 14, border: `1px solid ${C.line2}`, background: '#FFFFFF', color: C.ink, fontSize: 14, cursor: 'pointer' }}>{t.ev.termsBack}</button>
                <button type="button" disabled={!termsOk || g.submitting} onClick={() => void submit(true)}
                  style={{ minHeight: 50, borderRadius: 14, border: 0, background: termsOk ? C.accent : C.disabled, color: '#FFFFFF', fontSize: 15, fontWeight: 600, cursor: termsOk ? 'pointer' : 'not-allowed' }}>{g.submitting ? t.sending : t.ev.termsSend}</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
