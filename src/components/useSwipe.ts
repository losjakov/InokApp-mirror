import { useRef, type TouchEvent } from 'react';

/** cloud_49 T8 (A-220 (1)): THE deliberate horizontal swipe of the app (the calendar's day, the reader's chapter): at least `min` px across
 *  and twice as much across as along - a scroll that drifts sideways is never a swipe. `step(1)` = to the next (finger to the left). */
export function useSwipe(step: (dir: 1 | -1) => void, min = 60) {
  const p0 = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: TouchEvent) => { const t = e.touches[0]; p0.current = t ? { x: t.clientX, y: t.clientY } : null; },
    onTouchEnd: (e: TouchEvent) => {
      const t = e.changedTouches[0], s = p0.current;
      p0.current = null;
      if (!t || !s) return;
      const dx = t.clientX - s.x, dy = t.clientY - s.y;
      if (Math.abs(dx) > min && Math.abs(dx) > 2 * Math.abs(dy)) step(dx < 0 ? 1 : -1);
    },
  };
}
