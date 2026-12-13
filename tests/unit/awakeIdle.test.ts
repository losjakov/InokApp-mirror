import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { awakeIdle, AWAKE_IDLE_MS } from '@/state/awakeIdle';
import { readerDefaults, readerFrom } from '@/state/readerSettings';

/** A-242: «Екран не гасне» ON by default, let go after 20 min idle, taken again by the next act (fake clock) */
describe('A-242 keep-awake idle', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  it('holds on the first act, releases after 20 min with no act, the next act takes it again', () => {
    const log: string[] = [];
    const a = awakeIdle(() => log.push('hold'), () => log.push('release'));
    a.act(); expect(log).toEqual(['hold']);
    vi.advanceTimersByTime(AWAKE_IDLE_MS - 1000); a.act(); // a scroll at 19:59 restarts the 20 minutes
    vi.advanceTimersByTime(AWAKE_IDLE_MS - 1); expect(log).toEqual(['hold']);
    vi.advanceTimersByTime(1); expect(log).toEqual(['hold', 'release']);
    a.act(); expect(log).toEqual(['hold', 'release', 'hold']);
    a.stop(); expect(log).toEqual(['hold', 'release', 'hold', 'release']);
    vi.advanceTimersByTime(AWAKE_IDLE_MS * 2); expect(log.length).toBe(4);
  });
  it('is ON when nothing is stored; a stored «off» wins', () => { expect(readerDefaults('uk').awake).toBe(true); expect(readerFrom({ awake: false }, 'uk').awake).toBe(false); });
});
