// Guest plan drawn in the style of the restaurant's own illustration (cream paper, thick walls, sage chairs).
// Coordinates are pixels of that drawing (1159×1357); tables come from the layout in % of the same drawing.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { Zone } from '../types';
import type { GuestAreas, GuestTable } from '../api';
import { ZONE_COLOR } from '../../shared/rules';

const PW = 1159, PH = 1357;
type Pt = [number, number];
interface Box { x: number; y: number; w: number; h: number }

/** Tappable floor of each area. Front and Back Row split the River Room. */
const AREA_SHAPES: Record<Zone, Pt[]> = {
  front: [[553, 345], [1125, 345], [1125, 478], [553, 478]],
  back: [[553, 478], [1125, 478], [1125, 635], [815, 635], [815, 730], [553, 730]],
  balcony: [[52, 463], [475, 463], [475, 345], [553, 345], [553, 730], [128, 730], [128, 655], [52, 655]],
  room: [[253, 730], [570, 730], [570, 1285], [253, 1285]],
};
const WALL: Pt[] = [[52, 463], [475, 463], [475, 345], [545, 345], [545, 338], [1127, 338], [1127, 637], [815, 637], [815, 730],
  [572, 730], [572, 1287], [250, 1287], [250, 730], [128, 730], [128, 655], [52, 655]];
/** Labels as on the drawing; `z` makes the label pick that area. */
const LABELS: { x: number; y: number; text: string; z?: Zone; size?: number }[] = [
  { x: 840, y: 326, text: 'FRONT ROW', z: 'front' }, { x: 698, y: 534, text: 'RIVER ROOM' },
  { x: 970, y: 664, text: 'BACK ROW', z: 'back' }, { x: 678, y: 758, text: 'BACK ROW', z: 'back' },
  { x: 300, y: 603, text: 'BALCONY', z: 'balcony' }, { x: 392, y: 781, text: 'BALCONY ROOM', z: 'room' },
];
/** Part of the drawing shown when no area is chosen: river to just below the counter seats. */
const BASE: Box = { x: 36, y: 118, w: 1103, h: 992 };

const INK = '#34322D', SAGE = '#A8AF9E', SAGE_D = '#6E7565', CREAM = '#F4E7D4', TABLE_LINE = '#8E7C61', LABEL = '#7C8A68';
const SERIF = 'Georgia, "Times New Roman", serif';

const poly = (p: Pt[]) => p.map(q => q.join(',')).join(' ');
const bbox = (p: Pt[]): Box => {
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
};
/** Box around `b` (plus padding) widened or heightened to the frame's shape. */
function fitBox(b: Box, ratio: number, pad = 40): Box {
  let w = b.w + pad * 2, h = b.h + pad * 2;
  if (w / h < ratio) w = h * ratio; else h = w / ratio;
  return { x: b.x + b.w / 2 - w / 2, y: b.y + b.h / 2 - h / 2, w, h };
}

/** River band with soft wavy edges. */
function River() {
  const wave = (y: number, amp: number) => {
    let d = `M 40 ${y}`;
    for (let x = 40; x <= 1120; x += 60) d += ` Q ${x + 30} ${y - amp} ${x + 60} ${y}`;
    return d;
  };
  return (
    <g>
      <rect x={40} y={198} width={1080} height={68} fill="#CFE2EE" />
      <path d={wave(200, 7)} stroke="#B9D4E6" strokeWidth={4} fill="none" />
      <path d={wave(264, 7)} stroke="#B9D4E6" strokeWidth={4} fill="none" />
      <path d={wave(222, 4)} stroke="#E4EFF6" strokeWidth={3} fill="none" opacity={0.8} />
      <path d={wave(246, 4)} stroke="#E4EFF6" strokeWidth={3} fill="none" opacity={0.8} />
      <text x={578} y={242} textAnchor="middle" fontFamily={SERIF} fontSize={25} letterSpacing={9} fill="#3E4A55">CHAO PHRAYA RIVER</text>
      <text x={578} y={160} textAnchor="middle" fontFamily={SERIF} fontSize={36} letterSpacing={7} fill="#4A4C47">WAT ARUN</text>
      <line x1={440} x2={716} y1={124} y2={124} stroke="#B9BDB2" strokeWidth={2} />
    </g>
  );
}

/** Armchair whose back faces away from the table: `a` is the rotation in degrees (0 = back to the top). */
function Chair({ x, y, a }: { x: number; y: number; a: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${a})`}>
      <rect x={-17} y={-19} width={34} height={17} rx={8} fill={SAGE} stroke={SAGE_D} strokeWidth={2} />
      <rect x={-14} y={-8} width={28} height={22} rx={6} fill="#C4C9BB" stroke={SAGE_D} strokeWidth={2} />
    </g>
  );
}
/** Rotation that turns a chair's back away from the table centre (cx, cy). */
const away = (x: number, y: number, cx: number, cy: number) => (Math.atan2(x - cx, -(y - cy)) * 180) / Math.PI;

function Label({ x, y, text }: { x: number; y: number; text: string }) {
  return <text x={x} y={y + 7} textAnchor="middle" fontFamily={SERIF} fontWeight={700} fontSize={20} fill="#3B3426" pointerEvents="none">{text}</text>;
}

/** One table drawn like the illustration: round tables, recliner seats (single, river-facing), counter diamonds, long table. */
function TableArt({ t }: { t: GuestTable }) {
  const cx = (t.x * PW) / 100, cy = (t.y * PH) / 100;
  const parts: ReactNode[] = [];
  if (t.seats === 1 && t.chairs === 'tb') {
    // Recliner facing the river, like S1–S6.
    return (
      <g transform={`translate(${cx} ${cy})`}>
        <line x1={0} y1={22} x2={0} y2={40} stroke={SAGE_D} strokeWidth={4} />
        <ellipse cx={0} cy={42} rx={12} ry={4} fill={SAGE_D} />
        <g transform="skewX(-14)">
          <rect x={-18} y={-44} width={36} height={20} rx={5} fill="#EDE5D6" stroke={TABLE_LINE} strokeWidth={2} />
          <rect x={-24} y={-26} width={48} height={48} rx={7} fill={CREAM} stroke={TABLE_LINE} strokeWidth={2} />
        </g>
        <Label x={-2} y={-2} text={t.label} />
      </g>
    );
  }
  if (t.seats === 1) {
    // Counter seat: diamond table with a chair to its left, like C1–C3.
    return (
      <g>
        <Chair x={cx - 52} y={cy} a={-90} />
        <rect x={cx - 24} y={cy - 24} width={48} height={48} rx={4} fill={CREAM} stroke={TABLE_LINE} strokeWidth={2} transform={`rotate(45 ${cx} ${cy})`} />
        <Label x={cx} y={cy} text={t.label} />
      </g>
    );
  }
  if (t.shape === 'round') {
    const r = t.seats >= 3 ? 40 : 36, gap = r + 17;
    const spots: Pt[] = [[cx - gap, cy], [cx + gap, cy]];
    if (t.seats >= 3) spots.push([cx, cy + gap]);
    if (t.seats >= 4) spots.push([cx, cy - gap]);
    spots.forEach(([x, y], i) => parts.push(<Chair key={i} x={x} y={y} a={away(x, y, cx, cy)} />));
    return (
      <g>
        {parts}
        <circle cx={cx} cy={cy} r={r} fill={CREAM} stroke={TABLE_LINE} strokeWidth={2} />
        <Label x={cx} y={cy} text={t.label} />
      </g>
    );
  }
  // Long table with chairs along the bottom (and top when more than three seats show).
  const w = 54 + 26 * Math.max(2, Math.ceil(t.seats / 2)), h = 44;
  const below = Math.min(t.seats, 2), above = Math.max(0, Math.min(t.seats, 4) - 2 - (t.seats === 3 ? 1 : 0));
  for (let i = 0; i < below; i++) { const x = cx - w / 2 + (w * (i + 0.5)) / below; parts.push(<Chair key={'b' + i} x={x} y={cy + h / 2 + 19} a={180} />); }
  for (let i = 0; i < above; i++) { const x = cx - w / 2 + (w * (i + 0.5)) / above; parts.push(<Chair key={'a' + i} x={x} y={cy - h / 2 - 19} a={0} />); }
  return (
    <g>
      {parts}
      <rect x={cx - w / 2} y={cy - h / 2} width={w} height={h} rx={3} fill={CREAM} stroke={TABLE_LINE} strokeWidth={2} />
      <Label x={cx} y={cy} text={t.label} />
    </g>
  );
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el); setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return { ref, w };
}

/** How far the guest can move around: the whole drawing below the temple name (roomy enough that every area view stays centred). */
const BOUNDS: Box = { x: 0, y: 100, w: 1175, h: 1245 };
/** Where the camera button sits for each area: just beside its name on the drawing. */
const PHOTO_AT: Record<Zone, Pt> = { front: [992, 318], back: [1088, 656], balcony: [410, 596], room: [548, 773] };
const MAX_ZOOM = 4;
type P = { x: number; y: number };
const mid = (ps: P[]): P => ({ x: ps.reduce((a, p) => a + p.x, 0) / ps.length, y: ps.reduce((a, p) => a + p.y, 0) / ps.length });
const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);

export interface ArtLabels { whole: string; zoomIn: string; zoomOut: string; photos: string; zone: (z: Zone) => string }

/**
 * The venue for the guest. Tapping anywhere in an area (its floor, a table or its name) picks that area and
 * the plan glides in to it. Guests can also drag to move and pinch (or use + / −) to zoom.
 * While the whole venue shows, a vertical swipe still scrolls the page; once zoomed in, one finger moves the plan.
 * `seq` changes on every pick, so tapping the same area again re-centres on it.
 */
export default function VenueArt({ info, focus, seq, picked, onArea, onWhole, onPhotos, labels }: {
  info: GuestAreas; focus: Zone | null; seq: number; picked: Zone | null; onArea: (z: Zone) => void; onWhole: () => void; onPhotos: (z: Zone) => void; labels: ArtLabels;
}) {
  const { ref, w } = useWidth();
  const ratio = BASE.w / BASE.h;
  const clampW = (vw: number) => Math.min(BASE.w, Math.max(BASE.w / MAX_ZOOM, vw));
  const clamp = (v: Box): Box => {
    const vw = clampW(v.w), vh = vw / ratio;
    return {
      x: Math.min(BOUNDS.x + BOUNDS.w - vw, Math.max(BOUNDS.x, v.x)),
      y: Math.min(BOUNDS.y + BOUNDS.h - vh, Math.max(BOUNDS.y, v.y)),
      w: vw, h: vh,
    };
  };
  const [view, setViewS] = useState<Box>(BASE);
  const [anim, setAnim] = useState(true);
  const viewRef = useRef(view);
  const setView = (v: Box, animate: boolean) => { viewRef.current = v; setAnim(animate); setViewS(v); };
  useEffect(() => {
    setView(focus ? clamp(fitBox(bbox(AREA_SHAPES[focus]), ratio)) : BASE, true);
    // Picking from the list below can leave the plan half scrolled away: bring all of it back into sight.
    if (focus) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [focus, seq]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Gestures (pointer events cover touch, pen and mouse).
  const pts = useRef(new Map<number, P>());
  const gest = useRef<{ view: Box; c: P; d: number; moved: boolean } | null>(null);
  /** When the last drag or pinch ended: the click that follows it must not pick an area. */
  const dragEnd = useRef(0);
  const local = (e: { clientX: number; clientY: number }): P => {
    const r = ref.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const begin = () => {
    const ps = [...pts.current.values()];
    gest.current = { view: viewRef.current, c: mid(ps), d: ps.length > 1 ? dist(ps[0], ps[1]) : 0, moved: gest.current?.moved ?? false };
  };
  const onDown = (e: ReactPointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!pts.current.size) gest.current = null;
    pts.current.set(e.pointerId, local(e));
    begin();
  };
  const onMove = (e: ReactPointerEvent) => {
    const s = gest.current;
    if (!s || !pts.current.has(e.pointerId)) return;
    pts.current.set(e.pointerId, local(e));
    const ps = [...pts.current.values()], c = mid(ps);
    if (!s.moved) {
      if (ps.length < 2 && dist(c, s.c) < 8) return; // still a tap
      s.moved = true;
      try { ref.current?.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    }
    const nw = clampW(ps.length > 1 && s.d > 0 ? s.view.w * (s.d / Math.max(1, dist(ps[0], ps[1]))) : s.view.w);
    // Keep the drawing point that was under the fingers' centre at the start under their centre now.
    const k0 = w / s.view.w, k1 = w / nw;
    const px = s.view.x + s.c.x / k0, py = s.view.y + s.c.y / k0;
    setView(clamp({ x: px - c.x / k1, y: py - c.y / k1, w: nw, h: nw / ratio }), false);
  };
  const onUp = (e: ReactPointerEvent) => {
    pts.current.delete(e.pointerId);
    if (gest.current?.moved) dragEnd.current = performance.now();
    if (pts.current.size) begin(); else gest.current = null;
  };
  /** Zoom by `f` (>1 = in) around a point of the frame (its centre by default). */
  const zoomBy = (f: number, at?: P, animate = true) => {
    const v = viewRef.current, k0 = w / v.w, c = at ?? { x: w / 2, y: w / ratio / 2 };
    const nw = clampW(v.w / f), k1 = w / nw, px = v.x + c.x / k0, py = v.y + c.y / k0;
    setView(clamp({ x: px - c.x / k1, y: py - c.y / k1, w: nw, h: nw / ratio }), animate);
  };
  // Trackpad pinch on a computer arrives as ctrl + wheel.
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const wheel = (e: WheelEvent) => { if (!e.ctrlKey) return; e.preventDefault(); zoomBy(Math.exp(-e.deltaY / 200), local(e), false); };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });

  const zoomed = view.w < BASE.w - 1;
  const k = w / BASE.w; // screen px per drawing px at the whole-venue view
  const sc = BASE.w / view.w;
  const transform = `translate(${-view.x * k * sc}px, ${-view.y * k * sc}px) scale(${sc})`;
  const ok = (z: Zone) => info.areas.find(a => a.zone === z)?.ok ?? false;
  const zones = Object.keys(AREA_SHAPES) as Zone[];
  const ctl: CSSProperties = { minWidth: 36, height: 36, borderRadius: 10, border: '1px solid #D9D0BF', background: 'rgba(255,255,255,.94)', color: INK, fontSize: 18, lineHeight: 1, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 10px', boxShadow: '0 1px 3px rgba(0,0,0,.08)' };
  const stop = (e: ReactPointerEvent) => e.stopPropagation();

  return (
    <div ref={ref} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
      onClickCapture={e => { if (performance.now() - dragEnd.current < 350) { e.stopPropagation(); e.preventDefault(); } }}
      style={{ position: 'relative', flex: 'none', width: '100%', aspectRatio: String(ratio), background: '#FBF7EF', border: '1px solid #E2DACB', borderRadius: 14, overflow: 'hidden', userSelect: 'none', WebkitUserSelect: 'none', WebkitTapHighlightColor: 'transparent', touchAction: zoomed ? 'none' : 'pan-y', cursor: zoomed ? 'grab' : 'default' }}>
      {w > 0 && (
        <svg width={PW * k} height={PH * k} viewBox={`0 0 ${PW} ${PH}`}
          style={{ position: 'absolute', left: 0, top: 0, transformOrigin: '0 0', transform, transition: anim ? 'transform .5s cubic-bezier(.2,.7,.2,1)' : 'none', overflow: 'visible' }}>
          <River />
          {/* Area floors: the tap targets, tinted by area. */}
          {zones.map(z => {
            const on = z === picked, can = ok(z);
            return (
              <polygon key={z} points={poly(AREA_SHAPES[z])} onClick={() => onArea(z)} style={{ cursor: 'pointer' }}
                fill={can ? ZONE_COLOR[z] : '#9A968E'} fillOpacity={on ? 0.3 : can ? 0.1 : 0.16}
                stroke={on ? ZONE_COLOR[z] : 'none'} strokeWidth={on ? 6 : 0} strokeLinejoin="round" />
            );
          })}
          {/* Fixtures: seat rails, counter, bar, windows. */}
          <g pointerEvents="none">
            <rect x={815} y={600} width={310} height={35} fill="#F6F0E4" stroke={INK} strokeWidth={2} />
            <rect x={568} y={695} width={162} height={27} fill="#F6F0E4" stroke={INK} strokeWidth={2} />
            <rect x={520} y={818} width={45} height={217} rx={4} fill="#CDD2C3" stroke="#959C88" strokeWidth={2} />
            <path d="M 362 1078 H 527 V 1134 H 420 V 1285 H 362 Z" fill="#CDD2C3" stroke="#959C88" strokeWidth={2} />
            {[705, 842, 988].map(x => <rect key={x} x={x} y={336} width={16} height={10} fill={INK} />)}
            <line x1={553} y1={345} x2={553} y2={730} stroke={INK} strokeWidth={2.5} />
            <line x1={250} y1={730} x2={572} y2={730} stroke={INK} strokeWidth={2.5} />
            <polygon points={poly(WALL)} fill="none" stroke={INK} strokeWidth={7} strokeLinejoin="miter" />
          </g>
          {/* Tables: tapping one picks its area. */}
          {info.tables.map(t => (
            <g key={t.id} onClick={() => onArea(t.zone)} style={{ cursor: 'pointer' }} opacity={ok(t.zone) ? 1 : 0.45}>
              <TableArt t={t} />
            </g>
          ))}
          {LABELS.map(l => {
            const z = l.z, on = !!z && z === picked;
            return (
              <text key={l.text + l.x} x={l.x} y={l.y} textAnchor="middle" fontFamily={SERIF} fontSize={l.size ?? 21} letterSpacing={4} fontWeight={on ? 700 : 400}
                fill={on ? ZONE_COLOR[z!] : LABEL} onClick={z ? () => onArea(z) : undefined} style={{ cursor: z ? 'pointer' : 'default' }} pointerEvents={z ? 'auto' : 'none'}>{l.text}</text>
            );
          })}
        </svg>
      )}
      {focus && <span style={{ position: 'absolute', left: 8, top: 8, background: '#FFFFFF', border: `1px solid ${ZONE_COLOR[focus]}`, borderRadius: 14, padding: '3px 10px', fontSize: 11, fontWeight: 600, color: ZONE_COLOR[focus], pointerEvents: 'none' }}>{labels.zone(focus)}</span>}
      {focus && w > 0 && (() => {
        // Camera button pinned beside the chosen area's name; it glides with the plan.
        const [px, py] = PHOTO_AT[focus], kk = w / view.w, c = ZONE_COLOR[focus];
        const glide = anim ? 'left .5s cubic-bezier(.2,.7,.2,1), top .5s cubic-bezier(.2,.7,.2,1)' : 'none';
        return (
          <button type="button" aria-label={`${labels.photos} · ${labels.zone(focus)}`} title={labels.photos} onPointerDown={stop} onClick={() => onPhotos(focus)}
            style={{ position: 'absolute', left: (px - view.x) * kk - 19, top: (py - view.y) * kk - 19, width: 38, height: 38, borderRadius: 19, border: `2px solid ${c}`, background: '#FFFFFF', color: c, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0, boxShadow: '0 2px 6px rgba(0,0,0,.18)', transition: glide }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h3l2-3h6l2 3h3v13H4z" /><circle cx="12" cy="13" r="4" /></svg>
          </button>
        );
      })()}
      <div onPointerDown={stop} style={{ position: 'absolute', right: 8, bottom: 8, display: 'flex', gap: 6 }}>
        {(zoomed || focus) && <button type="button" onClick={() => { onWhole(); setView(BASE, true); }} style={{ ...ctl, fontSize: 12, fontWeight: 600 }}>{labels.whole}</button>}
        <button type="button" aria-label={labels.zoomOut} onClick={() => zoomBy(1 / 1.6)} disabled={!zoomed} style={{ ...ctl, opacity: zoomed ? 1 : 0.4 }}>−</button>
        <button type="button" aria-label={labels.zoomIn} onClick={() => zoomBy(1.6)} disabled={view.w <= BASE.w / MAX_ZOOM + 1} style={ctl}>+</button>
      </div>
    </div>
  );
}
