import type { BibleBook, BibleManifest } from './types';

/**
 * cloud_51 T10 (A-264): THE rules of the reader's bookmarks - movable named ribbons with a daily portion and the Optina rule. Pure (the
 * day is passed in): the repo stores, the screens show, these decide. A place = the canonical book / chapter / verse, the same in every text.
 */
export type Scope = 'gospel' | 'apostol' | 'acts' | 'epistles';
export const SCOPES: readonly Scope[] = ['gospel', 'apostol', 'acts', 'epistles'];
export interface Place { code: string; ch: number; v: number }
export interface Bookmark extends Place {
  id: number; name: string; color: number; scope: Scope | null; created: number; moved: number;
  /** the place before the last move (undo) */ prev: (Place & { moved: number; day: string | null; from: Place | null }) | null;
  portion: number; rule: 'optina' | null;
  /** the local date of the last move and the place at that day's FIRST move */ day: string | null; from: Place | null;
}
export const COLORS = [1, 2, 3, 4, 5] as const;

/** J14: scopes by the manifest - gospel = group `gospel` (89); apostol = `apostol` + `rev` (171); acts = `Act` (28); epistles = `apostol` without Act (121) */
export function scopeHas(b: Pick<BibleBook, 'code' | 'group'>, s: Scope | null): boolean {
  switch (s) {
    case null: return true;
    case 'gospel': return b.group === 'gospel';
    case 'apostol': return b.group === 'apostol' || b.group === 'rev';
    case 'acts': return b.code === 'Act';
    case 'epistles': return b.group === 'apostol' && b.code !== 'Act';
  }
}
export type ChapterAt = { code: string; ch: number };
/** the scope's chapters in the app's order of books (`ord`); null = the whole manifest */
export function chaptersOf(m: Pick<BibleManifest, 'books'>, s: Scope | null): ChapterAt[] {
  return m.books.filter((b) => scopeHas(b, s)).sort((a, b) => a.ord - b.ord).flatMap((b) => Array.from({ length: b.chapters }, (_, i) => ({ code: b.code, ch: i + 1 })));
}
const at = (l: ChapterAt[], p: Pick<Place, 'code' | 'ch'> | null): number => (p ? l.findIndex((x) => x.code === p.code && x.ch === p.ch) : -1);
/** the local date «2026-12-17» (a new local date = a new day; a time-zone change follows the phone's clock) */
export const localDay = (d: Date = new Date()): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** the day's portion; the Optina rule reads the LAST SEVEN chapters of the apostol scope (Rev 16-22) one a day - decided by the DAY's first
 *  place (J12: on the day Rev 15 is finished the portion is still 2) */
export function portionOf(m: Pick<BibleManifest, 'books'>, b: Bookmark, today: string): number {
  if (b.rule !== 'optina' || b.scope !== 'apostol') return b.portion;
  const l = chaptersOf(m, 'apostol');
  const start = b.day === today && b.from ? b.from : b;
  return at(l, start) >= l.length - 7 ? 1 : b.portion;
}
/** chapters read today = between the day's first place and the place now, inside the scope, never below 0 */
export function readToday(m: Pick<BibleManifest, 'books'>, b: Bookmark, today: string): number {
  if (b.day !== today || !b.from) return 0;
  const l = chaptersOf(m, b.scope);
  return Math.max(0, at(l, b) - at(l, b.from));
}
/** what is left today (0 = reached; no portion = 0) */
export const leftToday = (m: Pick<BibleManifest, 'books'>, b: Bookmark, today: string): number => Math.max(0, portionOf(m, b, today) - readToday(m, b, today));
/** a move: the place, the time, the day; the day's first place kept while the date is the same; the old place for undo */
export function moved(b: Bookmark, p: Place, now: number, today: string): Bookmark {
  return { ...b, code: p.code, ch: p.ch, v: p.v, moved: now, day: today, from: b.day === today && b.from ? b.from : { code: b.code, ch: b.ch, v: b.v },
    prev: { code: b.code, ch: b.ch, v: b.v, moved: b.moved, day: b.day, from: b.from } };
}
/** undo of a move: place, moved_at, day, day_from given back */
export const unmoved = (b: Bookmark): Bookmark => (b.prev ? { ...b, code: b.prev.code, ch: b.prev.ch, v: b.prev.v, moved: b.prev.moved, day: b.prev.day, from: b.prev.from, prev: null } : b);
/** the next chapter inside the scope (verse 1), null = the scope's last chapter (J13: «Прочитано все» + «Почати спочатку») */
export function nextIn(m: Pick<BibleManifest, 'books'>, b: Pick<Bookmark, 'code' | 'ch' | 'scope'>): Place | null {
  const l = chaptersOf(m, b.scope);
  const i = at(l, b);
  return i >= 0 && i + 1 < l.length ? { ...l[i + 1], v: 1 } : null;
}
/** restart = the scope's first chapter, verse 1, `day` and `day_from` empty (J13) */
export function restarted(m: Pick<BibleManifest, 'books'>, b: Bookmark, now: number): Bookmark {
  const f = chaptersOf(m, b.scope)[0];
  return { ...b, code: f.code, ch: f.ch, v: 1, moved: now, day: null, from: null, prev: { code: b.code, ch: b.ch, v: b.v, moved: b.moved, day: b.day, from: b.from } };
}
/** chapters BEFORE the place (the card's «10 з 89 глав») */
export const doneOf = (m: Pick<BibleManifest, 'books'>, b: Bookmark): { n: number; of: number } | null => {
  if (!b.scope) return null;
  const l = chaptersOf(m, b.scope);
  return { n: Math.max(0, at(l, b)), of: l.length };
};
/** the first colour no bookmark has (all taken = 1) */
export const freeColor = (all: Bookmark[]): number => COLORS.find((c) => !all.some((b) => b.color === c)) ?? 1;
/** the bookmark the sheet / chapter's end speaks of first: the one opened in this visit, else the one whose scope holds this book, else the last moved */
export function firstOf(all: Bookmark[], active: number | null, book: Pick<BibleBook, 'code' | 'group'> | null): Bookmark | undefined {
  const byMoved = [...all].sort((a, b) => b.moved - a.moved);
  return byMoved.find((b) => b.id === active) ?? (book ? byMoved.find((b) => b.scope && scopeHas(book, b.scope)) : undefined) ?? byMoved[0];
}
/** cloud_52 T3 (A-272 (2)): the reader's own place, or null when a bookmark already speaks for it: it stands in the same chapter within 3 verses,
 *  or was just moved on from that chapter (the chapter's end writes the place once more within the minute) */
const NEAR = 3, JUST = 60_000;
export const ownPlace = <P extends Place & { opened_at: number }>(p: P, all: Bookmark[]): P | null => (all.some((b) =>
  (b.code === p.code && b.ch === p.ch && Math.abs(b.v - p.v) <= NEAR)
  || (b.prev?.code === p.code && b.prev.ch === p.ch && b.moved >= p.opened_at - JUST)) ? null : p);
/** the scope's first chapter, verse 1 (a new bookmark made away from the text starts there; an own name = the Gospel's) */
export const startOf = (m: Pick<BibleManifest, 'books'>, s: Scope | null): Place => ({ ...chaptersOf(m, s ?? 'gospel')[0], v: 1 });

/** cloud_52 T1 (A-270 (6)(7)): THE Optina rule = a PAIR, the Gospel 1 chapter a day and the Apostle 2, each with `rule: 'optina'`. The person
 *  chooses the two bookmarks. 1.0.24 marked only the Apostle: an old pair = the Apostle's rule + the Gospel bookmark of 1 a day. A half (one of the
 *  two gone) is no rule. */
export type RuleScope = 'gospel' | 'apostol';
export const RULE: readonly (readonly [RuleScope, number])[] = [['gospel', 1], ['apostol', 2]];
export function rulePair(all: Bookmark[]): Record<RuleScope, Bookmark> | null {
  const apostol = all.find((b) => b.rule === 'optina' && b.scope === 'apostol');
  const gospel = all.find((b) => b.rule === 'optina' && b.scope === 'gospel') ?? all.find((b) => b.scope === 'gospel' && b.portion === 1);
  return apostol && gospel ? { gospel, apostol } : null;
}
export const inRule = (all: Bookmark[], id: number): boolean => { const p = rulePair(all); return !!p && (p.gospel.id === id || p.apostol.id === id); };
/** the bookmarks a half of the rule may take: that scope's, or an own name standing in those books (it then gets the scope) */
export const fitsRule = (m: Pick<BibleManifest, 'books'>, b: Bookmark, s: RuleScope): boolean => {
  if (b.scope !== null) return b.scope === s;
  const k = m.books.find((x) => x.code === b.code);
  return !!k && scopeHas(k, s);
};
const unruled = (b: Bookmark): Bookmark => ({ ...b, rule: null, portion: 0 });
/** the rows to write when the rule starts (or its bookmarks are changed) on the chosen ids; `null` = a new bookmark from the scope's beginning.
 *  A bookmark that leaves the rule loses it and its portion, never its place. `named(name)` = «Євангеліє · Оптина» beside a taken name. */
export function optinaRows(m: Pick<BibleManifest, 'books'>, all: Bookmark[], pick: Record<RuleScope, number | null>, names: Record<RuleScope, string>, named: (name: string) => string, now: number): Bookmark[] {
  const p = rulePair(all);
  const out = [p?.gospel, p?.apostol, ...all.filter((b) => b.rule === 'optina')]
    .filter((b, i, l): b is Bookmark => !!b && b.id !== pick.gospel && b.id !== pick.apostol && l.findIndex((x) => x?.id === b.id) === i).map(unruled);
  let id = Math.max(now, ...all.map((b) => b.id + 1));
  for (const [scope, portion] of RULE) {
    const had = all.find((b) => b.id === pick[scope]);
    if (had) out.push({ ...had, scope, portion, rule: 'optina' });
    else out.push({ id: id++, name: all.some((b) => b.name === names[scope]) ? named(names[scope]) : names[scope], color: freeColor([...all, ...out]), scope, ...startOf(m, scope),
      created: now, moved: now, prev: null, portion, rule: 'optina', day: null, from: null });
  }
  return out;
}
/** the rule off, the bookmarks kept: the rule and its portion go, the places stay */
export const optinaOff = (all: Bookmark[]): Bookmark[] => { const p = rulePair(all); return p ? [unruled(p.gospel), unruled(p.apostol)] : []; };
/** one of the pair is deleted by hand = no half rule: the other one is no longer led by it (its portion stays) */
export function restOfRule(all: Bookmark[], id: number): Bookmark[] {
  const p = rulePair(all);
  if (!p || !inRule(all, id)) return [];
  const other = p.gospel.id === id ? p.apostol : p.gospel;
  return other.rule ? [{ ...other, rule: null }] : [];
}
