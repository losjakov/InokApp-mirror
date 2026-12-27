# S509 TRIAL (A-279 titla) over a279: ONE row of words per verse (word + its raw place); cs words under a titlo read as their full word
import pathlib, subprocess, json, re, gzip
C = pathlib.Path(__file__).parent; A = C / 'S507_app'; F = A / 'src/data/bible/search.ts'
T = json.loads((C / 'S509_titla.json').read_text('utf-8'))
fix = {k: re.sub('глаголгол', 'глагол', v) for k, v in T.items()}
fix.update({'млнец': 'младенец', 'осщенных': 'освященных', 'прроче': 'пророче', 'првниче': 'праведниче', 'блгодетельствуя': 'благодетельствуя', 'блголепно': 'благолепно', 'блготворение': 'благотворение', 'аггльскою': 'ангельскою', 'осщся': 'освящся', 'стительство': 'святительство', 'блгословствуя': 'благословствуя', 'мриам': 'мариам'})
fix = {k.replace('оу', 'у', 1) if k.startswith('оу') else k: v for k, v in fix.items()}
(A / 'src/data/bible/titla.json').write_text(json.dumps(dict(sorted(fix.items())), ensure_ascii=False, indent=0), 'utf-8', newline='\n')
def sub(a, b, n=1):
    t = F.read_text('utf-8'); assert t.count(a) == n, (a[:90], t.count(a)); F.write_text(t.replace(a, b), 'utf-8', newline='\n')
if 'wordRow' not in F.read_text('utf-8'):
    sub("import type { TextKey } from './types';", "import type { TextKey } from './types';\nimport TITLA from './titla.json';")
    sub("'ꙑ': 'ы' };", "'ꙑ': 'ы', 'ᲂ': 'о' };")
    sub("/** a phrase = its words in a row", """/** the words of a text in their row, each with its raw place; a Church Slavonic word under a titlo is read in full («бг҃ъ» = «бог») */
const TITLO = /[\\u0483\\u0487\\u2de0-\\u2dff]/;
const FULL = TITLA as Record<string, string>;
export interface RowWord { w: string; a: number; b: number }
export function wordRow(raw: string, k: TextKey): RowWord[] {
  const { norm, at, end } = normMapOf(raw, k);
  return [...norm.matchAll(WORD)].map((m) => {
    const a = at[m.index!], b = end[m.index! + m[0].length - 1];
    const w0 = isOld(k) ? m[0].replace(/^оу/, 'у') : m[0];
    return { w: isOld(k) && TITLO.test(raw.slice(a, b)) ? FULL[w0] ?? w0 : w0, a, b };
  });
}
/** a phrase = its words in a row""")
    sub("""const rowOf = (norm: string): string => ` ${wordsOf(norm).join(' ')} `;
const hasPhrase = (norm: string, p: string): boolean => rowOf(norm).includes(` ${p} `);""", "const hasPhrase = (row: string, p: string): boolean => ` ${row} `.includes(` ${p} `);")
    sub("    const n = normalize(v.raw, key); norm.push(n);", "    const n = wordRow(v.raw, key).map((x) => x.w).join(' '); norm.push(n);")
    sub("  const { norm, at, end } = normMapOf(raw, k);\n  const out", "  const out")
    sub("  const ws = [...norm.matchAll(WORD)].map((m) => ({ w: m[0], a: at[m.index!], b: end[m.index! + m[0].length - 1] }));\n", "  const ws = wordRow(raw, k);\n")
    sub("const n = wordsOf(normalize(p, k)).join(' ');", "const n = wordRow(p, k).map((x) => x.w).join(' ');")
    sub("  const all = wordsOf(normalize(rest, k));", "  const all = wordRow(rest, k).map((x) => x.w);")
for c in ('npx --no-install tsc --noEmit -p tsconfig.json', f'npx --no-install vite build --outDir {C}\\S509_dist_279 --emptyOutDir'):
    r = subprocess.run(c, cwd=A, shell=True, capture_output=True, text=True, encoding='utf-8', errors='replace'); print(c[:40], r.returncode, (r.stdout + r.stderr)[-1500:] if r.returncode else 'ok')
o = open(C / 'S509_glagol.txt', 'w', encoding='utf-8')
for k in ('csg', 'cs'):
    j = json.loads(gzip.open(A / f'fixtures/bible_{k}.json.gz').read())['books']
    for b, chs in j.items():
        for ch, c in chs.items():
            for v in c['verses']:
                t = ' '.join(p['text'] for p in v['parts'])
                if re.search('глаго[́]?лгол|глагол[́]?гол|учени[́]?ицы', t): print(k, b, ch, v['v'], t[:200], file=o)
o.close()
