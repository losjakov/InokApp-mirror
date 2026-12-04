import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { APP_VERSION } from '@/app/version';

/** A-117 A5: the tag run's Google Play upload - a DRAFT on INTERNAL testing, the notes of THIS version, the versionCode of THE rule */
describe('Google Play upload (scripts/play_upload.py)', () => {
  const body = JSON.parse(execFileSync('python3', ['-I', 'scripts/play_upload.py', 'body', 'package.json', 'store/release_notes'], { encoding: 'utf8' }));
  const [x, y, z] = APP_VERSION.split('.').map(Number);
  it('internal testing, a draft, this version', () => {
    expect(body.track).toBe('internal');
    expect(body.releases).toHaveLength(1);
    expect(body.releases[0].status).toBe('draft');
    expect(body.releases[0].versionCodes).toEqual([String(x * 10000 + y * 100 + z)]);
    expect(body.releases[0].name).toBe(`${x * 10000 + y * 100 + z} (${APP_VERSION})`);
  });
  it('the notes = the Google Play texts of store/release_notes/<version>.md (the App Store line left out, A-156)', () => {
    const t = JSON.parse(execFileSync('python3', ['-I', 'scripts/play_upload.py', 'texts', 'package.json', 'store/release_notes'], { encoding: 'utf8' }));
    expect(body.releases[0].releaseNotes).toEqual([{ language: 'uk', text: t.play.uk }, { language: 'ru-RU', text: t.play.ru }, { language: 'en-US', text: t.play.en }]);
    for (const n of body.releases[0].releaseNotes) expect(n.text).not.toContain('App Store');
  });
  it('REVIEW cloud_43 NOTE 4: `texts` prints UTF-8 on a cp1251 console (Windows) - the same text, no UnicodeEncodeError', () => {
    // a cp1251 console, as Windows gives one (`-I` ignores PYTHONIOENCODING, so the console's stream is made by hand)
    const cp1251 = "import io, runpy, sys; sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='cp1251'); sys.argv = ['play_upload.py', 'texts', 'package.json', 'store/release_notes']; runpy.run_path('scripts/play_upload.py', run_name='__main__')";
    const out = execFileSync('python3', ['-I', '-c', cp1251]);
    const t = JSON.parse(out.toString('utf8'));
    expect(t.play.uk).toMatch(/[ІЇЄіїєґ]/); // Ukrainian letters survive the cp1251 console (cloud_47: 1.0.20's approved text carries no «•»)
    expect(t).toEqual(JSON.parse(execFileSync('python3', ['-I', 'scripts/play_upload.py', 'texts', 'package.json', 'store/release_notes'], { encoding: 'utf8' })));
  });
  it('the workflow: the tag run only, after the AAB artifact, skipped without the secret', () => {
    const wf = readFileSync('.github/workflows/build.yml', 'utf8');
    const step = wf.slice(wf.indexOf('- name: Google Play - the AAB'));
    expect(step).toMatch(/^\s*- name: Google Play[^\n]*\n\s+if: startsWith\(github\.ref, 'refs\/tags\/v'\)/);
    expect(wf.indexOf('name: app-release.aab')).toBeLessThan(wf.indexOf('- name: Google Play - the AAB'));
    expect(step).toMatch(/SKIPPED - no secret PLAY_SERVICE_ACCOUNT_JSON/);
    expect(step).not.toMatch(/echo "\$PLAY_SERVICE_ACCOUNT_JSON"|cat "\$K"/);
  });
});
