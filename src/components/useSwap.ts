import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

/**
 * A-250 (cloud_50): THE «keep the previous until the next is ready» hook (React's recommended pattern - the semantics of a transition /
 * `useDeferredValue`): while the content of a new key is read, the OLD content stays on screen untouched; the new one replaces it in ONE
 * commit (no blank, no loader frame, no layout jump). `peek` answers at once from memory (a prefetched neighbour = the same render).
 *  value - the last READY value (of any key); vkey - the key it belongs to; ready - it is the current key's; slow - not ready for > SLOW_MS.
 * `load(emit)` starts the reading of the current key and may emit more than once (kept copy, then the server's); it returns its cleanup.
 */
export const SLOW_MS = 300;
export interface Swap<T> { value: T | null; vkey: string | null; ready: boolean; slow: boolean }
export function useSwap<T>(key: string | null, load: (emit: (v: T) => void) => (() => void) | void, peek?: (key: string) => T | undefined): Swap<T> {
  const [got, setGot] = useState<{ k: string; v: T } | null>(null);
  const [slowKey, setSlowKey] = useState<string | null>(null);
  const loadRef = useRef(load);
  useLayoutEffect(() => { loadRef.current = load; });
  const now = key !== null ? peek?.(key) : undefined;
  if (key !== null && now !== undefined && (got?.k !== key || got.v !== now)) setGot({ k: key, v: now }); // derived state: the same render
  useEffect(() => {
    if (key === null) return undefined;
    let on = true;
    const stop = loadRef.current((v) => { if (on) setGot({ k: key, v }); });
    const t = window.setTimeout(() => { if (on) setSlowKey(key); }, SLOW_MS);
    return () => { on = false; window.clearTimeout(t); if (typeof stop === 'function') stop(); };
  }, [key]);
  const ready = key !== null && got?.k === key;
  return { value: got?.v ?? null, vkey: got?.k ?? null, ready, slow: !ready && slowKey === key && key !== null };
}

/** A-250 (4): the box keeps its last height for the swap commit (min-height = the old height), released the next frame - the content
 *  below never moves while a step is read */
export function useHoldHeight<E extends HTMLElement>(swapKey: string | null): RefObject<E | null> {
  const ref = useRef<E | null>(null);
  const last = useRef(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (last.current) el.style.minHeight = `${last.current}px`;
    const raf = requestAnimationFrame(() => { el.style.minHeight = ''; last.current = el.getBoundingClientRect().height; });
    return () => { cancelAnimationFrame(raf); last.current = el.getBoundingClientRect().height; };
  }, [swapKey]);
  return ref;
}
