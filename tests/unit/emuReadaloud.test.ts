import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** cloud_54 E-20: the stand's own reading of the voice's step, run by bash on lines the system really printed (API 31 and 34) */
const SCRIPT = readFileSync(new URL('../../scripts/emu_readaloud.sh', import.meta.url), 'utf8');
const idx = SCRIPT.match(/^ {2}idx\(\) \{.*\}$/m)?.[0] ?? '';
const step = (state: string) => execFileSync('bash', ['-c', `PKG=info.inok.app\nadb() { printf '%s\\n' '    package=info.inok.app' '      active=true' '      ${state}'; }\n${idx}\nidx`], { encoding: 'utf8' }).trim();

describe('the step of the voice, read from the system', () => {
  it('one number, not «buffered position» as well', () => {
    expect(step('state=PlaybackState {state=2, position=11, buffered position=0, speed=0.0, updated=1492464, actions=567, custom actions=[], active item id=-1, error=null}')).toBe('11');
    expect(step('state=PlaybackState {state=PLAYING(3), position=12, buffered position=0, speed=1.0, updated=970900, actions=567, custom actions=[], active item id=-1, error=null}')).toBe('12');
  });
  it('no session = -1', () => { expect(step('nothing here')).toBe('-1'); });
});
