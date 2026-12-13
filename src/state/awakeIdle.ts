/**
 * cloud_49 A-242 (InokSite 803): «Екран не гасне» holds the screen while the reader is used, and lets it sleep after AWAKE_IDLE_MS with no
 * scroll / swipe / tap / key; the next act takes it again. Pure (the hold / release and the clock are given) - Android and iOS share it.
 */
export const AWAKE_IDLE_MS = 20 * 60 * 1000;
export interface AwakeIdle { act(): void; stop(): void }
export function awakeIdle(hold: () => void, release: () => void, ms: number = AWAKE_IDLE_MS): AwakeIdle {
  let held = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const sleep = () => { timer = undefined; if (held) { held = false; release(); } };
  const act = () => {
    if (!held) { held = true; hold(); }
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(sleep, ms);
  };
  const stop = () => { if (timer !== undefined) clearTimeout(timer); timer = undefined; if (held) { held = false; release(); } };
  return { act, stop };
}
