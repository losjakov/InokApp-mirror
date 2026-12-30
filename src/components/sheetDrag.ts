/**
 * cloud_54 T1 (A-313, S3): when a drag of a sheet by its head closes it - pulled down past a quarter of its height, or let go while moving down
 * quicker than 0.5 px/ms after at least 24 px. Anything else = the sheet goes back.
 */
export const DRAG_QUICK_AFTER = 24;
export const DRAG_QUICK = 0.5;
/** the speed is that of the last moment of the finger, not of the whole way */
export const DRAG_SPEED_MS = 100;
export const dragCloses = (dy: number, speed: number, height: number): boolean =>
  dy > 0 && (dy > height / 4 || (dy >= DRAG_QUICK_AFTER && speed > DRAG_QUICK));
/** px per ms over the last `DRAG_SPEED_MS` before the finger left (a finger that rested before it left = 0) */
export function dragSpeed(way: { y: number; at: number }[], end: number): number {
  const near = way.filter((p) => end - p.at <= DRAG_SPEED_MS);
  if (near.length < 2) return 0;
  const a = near[0], b = near[near.length - 1];
  return (b.y - a.y) / Math.max(1, end - a.at);
}
