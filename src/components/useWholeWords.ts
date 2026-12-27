import { useLayoutEffect, type RefObject } from 'react';

/** NOTE 4: the smallest size a line shrinks to so that no word is broken inside (the type scale's secondary size) */
export const WHOLE_MIN_PX = 14;

/**
 * NOTE 4 (REVIEW cloud_38) + C13 (cloud_52): a wrapping line never breaks INSIDE a word - a word wider than the room shrinks the line's size
 * step by step (to WHOLE_MIN_PX; only a word longer even then may break: `data-long`), measured again whenever the room or the words change.
 * Used by the page header's title, the wide buttons, the calendar's date, the reader's chapter. The element's CSS keeps `overflow-wrap: normal`.
 */
export function useWholeWords(ref: RefObject<HTMLElement | null>, words: string, on = true): void {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!on || !el || typeof ResizeObserver === 'undefined') return;
    const fit = () => {
      el.style.fontSize = ''; el.dataset.long = '0';
      let px = parseFloat(getComputedStyle(el).fontSize);
      while (el.scrollWidth > el.clientWidth + 1 && px > WHOLE_MIN_PX) { px -= 1; el.style.fontSize = `${px}px`; }
      if (el.scrollWidth > el.clientWidth + 1) el.dataset.long = '1';
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el); if (el.parentElement) ro.observe(el.parentElement); // a line as wide as its words does not see its room grow
    fit();
    return () => ro.disconnect();
  }, [ref, words, on]);
}
