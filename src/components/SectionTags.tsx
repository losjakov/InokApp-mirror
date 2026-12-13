import { IonIcon } from '@ionic/react';
import { pricetagsOutline } from 'ionicons/icons';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { NewsTheme, TagIndexItem } from '@/data/api/types';
import { byTheme, fetchIndex, keptIndex, keptThemes } from '@/data/repo/tagIndex';
import type { ArticleKind } from '@/data/source';
import { tagPath } from '@/app/linkRoute';
import { tCount, type Lang } from '@/i18n';
import { useApp } from '@/state/AppContext';
import { TagFold, type TagFoldItem } from './TagFold';
import { TAGS_PATH } from './SectionsLink';

/** ONE kept copy per language for every user of the hook (the fold, the theme chip, the article's theme chips, «Теги»): read from the DB
 *  once, the server asked at most once per language while the app runs; each answer re-renders every user (offline = the kept one) */
type Got = { index: TagIndexItem[] | null; themes: NewsTheme[] | null };
const got = new Map<Lang, Got>();
const asked = new Set<Lang>();
const users = new Set<() => void>();
const tell = () => users.forEach((f) => f());
/** A-213: the kept tag index + news themes of a language; null = never received (no block) */
export function useTagThemes(): Got {
  const { db, lang } = useApp();
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump((n) => n + 1);
    users.add(f);
    const read = async () => { const [index, themes] = await Promise.all([keptIndex(db, lang, false), keptThemes(db, lang)]); got.set(lang, { index, themes }); tell(); };
    if (!got.has(lang)) void read();
    if (!asked.has(lang)) { asked.add(lang); fetchIndex(db, lang, false).then(read, () => asked.delete(lang)); }
    return () => { users.delete(f); };
  }, [db, lang]);
  return got.get(lang) ?? { index: null, themes: null };
}

/**
 * A-213 (cloud_49 T5): «Теги розділу» at the END of the «Статті» / «Відео» / «Новини» tabs (after «Показати більше», before «Поділитися»):
 * THE `TagFold`, collapsed, never remembered; Статті / Відео = the section's tags with counts by count (as the site); Новини = the groups
 * Події · Випробування · Люди, each heading «<theme> · N новин ›» opening the theme's news (`onTheme`). «Усі» = ONE row «Усі теги ›» -> «Теги».
 * Never loaded index = nothing.
 */
export function SectionTags({ kind, onTheme }: { kind: 'all' | ArticleKind | string; onTheme: (code: string) => void }) {
  const { t, lang, config } = useApp();
  const navigate = useNavigate();
  const { index, themes } = useTagThemes();
  if (kind === 'all') {
    if (config && config.features.tags_multi !== true) return null;
    return (
      <button type="button" className="all-tags" onClick={() => navigate(TAGS_PATH)} data-testid="all-tags">
        <IonIcon icon={pricetagsOutline} aria-hidden="true" />
        <span className="all-tags__label">{t('tags.all_tags')}</span>
      </button>
    );
  }
  if (!index || !['publication', 'video', 'news'].includes(kind)) return null;
  const own = index.filter((x) => x.kind === kind).sort((a, b) => b.count - a.count);
  const chip = (x: TagIndexItem): TagFoldItem => ({ key: String(x.id), label: x.name, count: x.count, onOpen: () => navigate(tagPath(x.id)) });
  if (kind !== 'news') return <TagFold label={t('tags.section')} items={own.map(chip)} testId="section-tags" />;
  const groups = byTheme(own, themes).map((g) => ({
    key: g.theme?.code ?? 'none',
    head: g.theme ? { label: `${g.theme.name} · ${tCount(t, lang, 'tags.count_news', g.theme.count)}`, onOpen: () => onTheme(g.theme!.code) } : undefined,
    items: g.items.map(chip),
  }));
  return <TagFold label={t('tags.section')} groups={groups} testId="section-tags" />;
}
