import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** cloud_54 T7: the tools of 1.0.26. */
const read = (p: string) => readFileSync(p, 'utf8');
describe('T7 the tools', () => {
  it('«over25» installs 1.0.25, by the tag\'s own digits; an unknown tag stops the job', () => {
    const y = read('.github/workflows/emulator.yml');
    const line = /T='\$\{\{ matrix\.tag \}\}'; (case .* esac)/.exec(y)![1];
    const run = (t: string) => { const r = spawnSync('bash', ['-c', `T='${t}'; ${line}; echo "$V"`], { encoding: 'utf8' }); return [r.status, r.stdout.trim().split('\n').pop()]; };
    for (const [t, v] of [['over21', 'v1.0.21'], ['over24', 'v1.0.24'], ['over25', 'v1.0.25'], ['over25near_gate', 'v1.0.25'], ['over26near_gate', 'v1.0.26'], ['t0lost', 'v1.0.24']]) expect(run(t), t).toEqual([0, v]);
    expect(run('over27')[0]).toBe(1); expect(run('over')[0]).toBe(1);
    expect(read('scripts/emu_over.sh')).not.toMatch(/= over24 \]/);
  });
  it.runIf(existsSync('store/history'))('the three pictures of /app/versions/: all with their words, or nothing is taken', () => {
    const d = mkdtempSync(join(tmpdir(), 'h26-')); writeFileSync(join(d, 'cancel-android.png'), 'x');
    const before = read('store/history/frames/manifest.json');
    const r = spawnSync('python3', ['-I', 'scripts/store_assemble.py', '--history', '1.0.26', d], { encoding: 'utf8' });
    expect(r.status).not.toBe(0); expect(r.stderr).toMatch(/REFUSED - wanted \['awake-android'/);
    expect(read('store/history/frames/manifest.json')).toBe(before);
    const alt = JSON.parse(read('store/history/frames/alt_1026.json')) as Record<string, Record<string, string>>;
    for (const k of ['cancel', 'awake', 'letters']) for (const l of ['uk', 'ru', 'en']) { expect(alt[k][l].length, `${k} ${l}`).toBeGreaterThan(20); expect(alt[k][l].length).toBeLessThanOrEqual(140); }
    for (const k of Object.keys(alt).filter((x) => x !== 'about')) expect(read('scripts/store_lib.sh'), 'the walk shoots it').toContain(`'${k}|`);
  });
});
