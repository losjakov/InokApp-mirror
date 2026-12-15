import { useEffect, useRef, useState } from 'react';
import { splitLavras } from '@/data/map/geojson';
import { InokMap, PLACE_ZOOM, boundsOf, fitHouses } from '@/data/map/inokMap';

/** the mini-map's label (`.minimap__chip`: 8 + 36 at the bottom) is what it draws over its edges */
const MINI_CHROME = { top: 0, right: 0, bottom: 44, left: 0 };
import type { MapPoint } from '@/data/repo/types';
import { isNative } from '@/native/platform';
import { useApp } from '@/state/AppContext';

/** the attribution the style's sources carry, as plain text (a mini-map has no control: it is one button) */
const creditOf = (sources: Record<string, unknown>) => [...new Set(Object.values(sources).flatMap((s) => {
  const a = (s as { attribution?: string }).attribution;
  return a ? [new DOMParser().parseFromString(a, 'text/html').body.textContent?.trim() ?? ''] : [];
}).filter(Boolean))].join(' ');

/**
 * A-254: the mini-map holds NO GL context after its first frame - a live WebGL canvas on «Про Комісію» / an eparchy killed the iPhone's
 * WebView process in a «GL context lost / restored» loop (cloud_50 ios runs 4-5; the same screen in 1.0.22; cloud_48 E23). The map is drawn
 * ONCE, its drawn frame (MapLibre `idle` + `data-drawn` 1, D61) is kept as a picture, the map is removed (its context lost) and the picture
 * stands in the same box - nothing changes for the eye, the whole box stays one button. The pictures are kept for this run per what they
 * show (style + houses / place + language + theme): coming back = the picture, no GL at all. A context lost BEFORE the frame = the stub
 * (`onStub`), never a second try in this mount.
 */
type Frame = { src: string; credit: string; markers: string };
const frames = new Map<string, Frame>();
const keyOf = (styleUrl: string, lang: string, houses?: MapPoint[], place?: [number, number]) => {
  const dark = document.documentElement.classList.contains('ion-palette-dark') ? 'd' : 'l';
  const what = place ? `p${place.join(',')}` : `h${(houses ?? []).map((h) => h.code).join(',')}`;
  return `${styleUrl}|${lang}|${dark}|${what}`;
};
/** browser screens only: the geometry checks (D50 / D53) read the LIVE mini-map (`__inokMiniMap`) - `window.__inokMiniLive = true` */
const keepLive = () => !isNative() && !!(window as unknown as { __inokMiniLive?: boolean }).__inokMiniLive;

/** PLAN 5: the mini-map's MapLibre part (lazy: the eparchy page and «Контакти» do not pay for MapLibre before it is shown).
 *  The ONE set-up (inokMap.ts), not interactive; the houses framed as the main map frames them (`?eparchy=`), or one place. */
export default function MiniMapCanvas({ styleUrl, houses, place, onStub, onCredit, onGlFail }: { styleUrl: string; houses?: MapPoint[]; place?: [number, number]; onStub: () => void; onCredit: (c: string) => void; onGlFail: () => void }) {
  const { lang } = useApp();
  const box = useRef<HTMLDivElement>(null);
  const key = keyOf(styleUrl, lang, houses, place);
  const [frame, setFrame] = useState<Frame | null>(() => frames.get(key) ?? null);
  useEffect(() => { if (frame) onCredit(frame.credit); }, [frame, onCredit]);
  useEffect(() => {
    if (!box.current || frame) return;
    const el = box.current;
    const b = houses ? boundsOf(houses) : null;
    let credit = '';
    let done = false;
    const c = InokMap.open({ container: el, styleUrl, lang, interactive: false, onGlFail, keepFrame: !keepLive(),
      ...(place ? { center: place, zoom: PLACE_ZOOM } : b ? { bounds: b } : {}), onFallback: onStub,
      onLayers: (m) => {
        c!.setHouses(houses ? splitLavras(houses, lang) : null);
        c!.setPlace(place ?? null);
        if (b) fitHouses(m, b, MINI_CHROME); // D50: THE fit of the main map, clear of its own label
        credit = creditOf(m.getStyle().sources);
        onCredit(credit);
        m.getContainer().dataset.ready = '1';
      } });
    if (!c) return; // A-182: the GL failed at once - the owner hides the mini-map
    if (!isNative()) (window as unknown as { __inokMiniMap?: unknown }).__inokMiniMap = c.map;
    const ro = new ResizeObserver(() => c.map.resize());
    ro.observe(el);
    const release = () => { done = true; ro.disconnect(); c.remove(); };
    // a context lost before the frame (the iPhone's loop): the stub at once, the map gone - no «restored» redraw, no second try
    c.map.on('webglcontextlost', () => { if (!done) { release(); onStub(); } });
    if (!keepLive()) {
      c.map.on('idle', () => { // after inokMap's own `idle` handler: `data-drawn` 1 = every tile and our houses are in the frame
        if (done || el.dataset.drawn !== '1') return;
        // cloud_50 RUN 9: a context lost during the first frame may reach `idle` before its own event - the stub, never a blank picture
        const g = (c.map as unknown as { painter?: { context?: { gl?: WebGLRenderingContext } } }).painter?.context?.gl;
        if (g?.isContextLost()) { release(); onStub(); return; }
        let src = '';
        try { src = c.map.getCanvas().toDataURL('image/png'); } catch { /* a tainted / lost canvas: the live map stays */ }
        if (!src.startsWith('data:image/png') || src.length < 1000) return;
        const f = { src, credit, markers: el.dataset.markers ?? '' };
        frames.set(key, f);
        release();
        setFrame(f);
      });
    }
    return () => { if (!done) release(); };
    // created once per mount: the screen keys the mini-map by what it shows
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div ref={box} className="minimap__canvas" data-testid="minimap-canvas" aria-hidden="true"
      {...(frame ? { 'data-ready': '1', 'data-drawn': '1', 'data-frame': '1', 'data-markers': frame.markers } : {})}>
      {frame && <img className="minimap__frame" src={frame.src} alt="" data-testid="minimap-frame" />}
    </div>
  );
}
