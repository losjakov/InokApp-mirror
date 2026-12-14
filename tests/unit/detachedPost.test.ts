import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// cloud_50 (mirror emulator 49259357167: InokPdf.make never answered, the job hung to its 80-min limit): a View that is never attached to a
// window (the PDF's off-screen WebView) keeps `post` / `postDelayed` runnables until it is attached = never. A file that makes its own
// `new WebView(` posts through a main-Looper Handler, never through a view.
const DIR = 'android/app/src/main/java/info/inok/app';
describe('no post on a detached view', () => {
  it('files that create a WebView post through a Handler', () => {
    const bad: string[] = [];
    for (const f of readdirSync(DIR).filter((x) => x.endsWith('.java'))) {
      const src = readFileSync(join(DIR, f), 'utf8').replace(/\/\/.*$/gm, '');
      if (!/new WebView\(/.test(src)) continue;
      for (const m of src.matchAll(/\b(\w+)\.post(?:Delayed)?\(/g)) if (!/^(MAIN|handler|main|ui)$/i.test(m[1])) bad.push(`${f}: ${m[0]}`);
    }
    expect(bad).toEqual([]);
  });
});
