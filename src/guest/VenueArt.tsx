// Guest plan: the restaurant's own floor plan drawing (public/plan.jpg, 1751×2000) with a tappable,
// tinted shape over each area. Coordinates below are pixels of that drawing.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import type { Zone } from '../types';
import type { GuestAreas } from '../api';
import { ZONE_COLOR } from '../../shared/rules';

const PLAN_SRC = '/plan.jpg';
const PW = 1751, PH = 2000;
const PAPER = '#1C1610'; // the drawing's background, to fill around it
type Pt = [number, number];
interface Box { x: number; y: number; w: number; h: number }

/** Tappable floor of each area, traced on the drawing. Front and Back Row split the River Room. */
const AREA_SHAPES: Record<Zone, Pt[]> = {
  front: [[782, 458], [1618, 458], [1618, 668], [782, 668]],
  back: [[782, 668], [1618, 668], [1618, 948], [1058, 948], [1058, 1036], [782, 1036]],
  balcony: [[126, 752], [776, 752], [776, 1066], [126, 1066]],
  room: [[262, 1072], [776, 1072], [776, 1784], [262, 1784]],
};
/** The handwritten "Front Row" / "Back Row" notes sit outside the walls: tapping them picks that area too. */
const NOTES: { z: Zone; box: Box }[] = [
  { z: 'front', box: { x: 1330, y: 328, w: 150, h: 50 } },
  { z: 'back', box: { x: 1095, y: 1044, w: 150, h: 50 } },
];
/** Part of the drawing shown when no area is chosen: from the temple's name to the bottom wall. */
const BASE: Box = { x: 90, y: 200, w: 1570, h: 1620 };

const poly = (p: Pt[]) => p.map(q => q.join(',')).join(' ');
const bbox = (p: Pt[]): Box => {
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
};
/** Box around `b` (plus padding) widened or heightened to the frame's shape. */
function fitBox(b: Box, ratio: number, pad = 50): Box {
  let w = b.w + pad * 2, h = b.h + pad * 2;
  if (w / h < ratio) w = h * ratio; else h = w / ratio;
  return { x: b.x + b.w / 2 - w / 2, y: b.y + b.h / 2 - h / 2, w, h };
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

/** How far the guest can move around (roomy enough that every area view stays centred). */
const BOUNDS: Box = { x: 0, y: 120, w: PW, h: 1820 };
/** Where the camera button sits for each area: just beside its name on the drawing. */
const PHOTO_AT: Record<Zone, Pt> = { front: [1548, 350], back: [1305, 1066], balcony: [622, 908], room: [482, 1506] };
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
  const ctl: CSSProperties = { minWidth: 36, height: 36, borderRadius: 10, border: '1px solid #D9D0BF', background: 'rgba(255,255,255,.94)', color: '#1C1B19', fontSize: 18, lineHeight: 1, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 10px', boxShadow: '0 1px 3px rgba(0,0,0,.08)' };
  const stop = (e: ReactPointerEvent) => e.stopPropagation();

  return (
    <div ref={ref} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
      onClickCapture={e => { if (performance.now() - dragEnd.current < 350) { e.stopPropagation(); e.preventDefault(); } }}
      style={{ position: 'relative', flex: 'none', width: '100%', aspectRatio: String(ratio), background: PAPER, border: '1px solid #3A3128', borderRadius: 14, overflow: 'hidden', userSelect: 'none', WebkitUserSelect: 'none', WebkitTapHighlightColor: 'transparent', touchAction: zoomed ? 'none' : 'pan-y', cursor: zoomed ? 'grab' : 'default' }}>
      {w > 0 && (
        <svg width={PW * k} height={PH * k} viewBox={`0 0 ${PW} ${PH}`}
          style={{ position: 'absolute', left: 0, top: 0, transformOrigin: '0 0', transform, transition: anim ? 'transform .5s cubic-bezier(.2,.7,.2,1)' : 'none', overflow: 'visible' }}>
          <image href={PLAN_SRC} x={0} y={0} width={PW} height={PH} preserveAspectRatio="none" pointerEvents="none" />
          {/* Area floors: the tap targets, tinted by area; areas that can't take this party are shaded. */}
          {zones.map(z => {
            const on = z === picked, can = ok(z);
            return (
              <polygon key={z} points={poly(AREA_SHAPES[z])} onClick={() => onArea(z)} style={{ cursor: 'pointer' }}
                fill={can ? ZONE_COLOR[z] : '#000000'} fillOpacity={on ? 0.42 : can ? 0.2 : 0.55}
                stroke={on ? '#FFFFFF' : can ? ZONE_COLOR[z] : 'none'} strokeOpacity={on ? 0.95 : 0.7} strokeWidth={on ? 7 : 3} strokeLinejoin="round" />
            );
          })}
          {NOTES.map(n => (
            <rect key={n.z} x={n.box.x} y={n.box.y} width={n.box.w} height={n.box.h} fill="transparent" onClick={() => onArea(n.z)} style={{ cursor: 'pointer' }} />
          ))}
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
