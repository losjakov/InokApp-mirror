import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** cloud_50 R2 (emulator 49399279578, API 31 + 34): PdfFooter's `\G` with find(start) anchored at `start` on the JVM (PdfFooterTest green)
 * but not in Android's ICU regex - every PDF lost its «N / M · inok.info» footer («Integer.intValue() on a null object reference»).
 * Android's regex is ICU: `\G` never appears in the app's Java; a region + lookingAt() is the portable anchor. */
describe('Android Java regex: no JVM-only anchors', () => {
  const dir = 'android/app/src/main/java/info/inok/app';
  it('no \\G in any Pattern of the app\'s Java sources', () => {
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.java'))) {
      const code = readFileSync(`${dir}/${f}`, 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
      expect(code, f).not.toMatch(/Pattern\.compile\("[^"]*\\\\G/);
    }
  });
  it('PdfFooter reads a reference «n g R» with region + lookingAt; a missing /Root says so (no unboxed null)', () => {
    const src = readFileSync(`${dir}/PdfFooter.java`, 'utf8');
    expect(src).toMatch(/r\.region\(v, n\);\s*if \(r\.lookingAt\(\)\) return r\.end\(\);/);
    expect(src).toMatch(/if \(root == null\) throw new IllegalStateException\("no \/Root reference: "/);
  });
});
