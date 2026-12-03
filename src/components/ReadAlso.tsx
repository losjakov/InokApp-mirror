import { IonList } from '@ionic/react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Article } from '@/data/api/types';
import { alsoBlocks, type AlsoBlocks } from '@/data/repo/readAlso';
import { online } from '@/native/network';
import { useApp } from '@/state/AppContext';
import { ArticleRow } from './ArticleRow';

/**
 * A-130 (1), R-54 + R-74 (cloud_47, T6; boards 01 / 04): under ONE opened item - «Схожі матеріали» first, then «Читайте також» (a publication,
 * a news item) / «Дивіться також» (a video); ONE component draws both (the `source` of a block is its only difference).
 * - asked only AFTER the item is shown (this mounts with the shown item; its effect runs after the paint) - it never holds the text;
 * - a publication / video: a compact bulleted list - a bold dot, «title — subtitle» in one font, the app's link colour, no photo / date /
 *   stars; a news item: rows of the news list (THE `ArticleRow`, A-15);
 * - without a network, on an error, an empty answer or without the site's flag: NOTHING - no heading, no message, no empty space (A-130).
 */
export function ReadAlso({ a }: { a: Pick<Article, 'id' | 'kind'> }) {
  const { lang, config } = useApp();
  const key = `${a.id}|${lang}`;
  const [got, setGot] = useState<{ key: string; blocks: AlsoBlocks } | null>(null); // the answer FOR this item (another item's never shows)
  const on = config?.features?.articles_related === true;
  useEffect(() => {
    if (!on) return;
    let live = true;
    void (async () => {
      if (!(await online())) return; // offline: no block, no request
      const blocks = await alsoBlocks(a, lang).catch(() => ({ similar: [], related: [] }));
      if (live) setGot({ key, blocks });
    })();
    return () => { live = false; };
  }, [key, a.kind, on]); // eslint-disable-line react-hooks/exhaustive-deps
  const b = on && got?.key === key ? got.blocks : null;
  if (!b) return null;
  return (
    <>
      <AlsoBlock a={a} items={b.similar} source="similar" />
      <AlsoBlock a={a} items={b.related} source="related" />
    </>
  );
}

function AlsoBlock({ a, items, source }: { a: Pick<Article, 'id' | 'kind'>; items: Article[]; source: 'similar' | 'related' }) {
  const { t } = useApp();
  const navigate = useNavigate();
  if (!items.length) return null;
  const open = (id: number) => navigate(`/articles?id=${id}`);
  const title = t(source === 'similar' ? 'articles.similar' : a.kind === 'video' ? 'articles.watch_also' : 'articles.read_also');
  const tid = source === 'similar' ? 'similar' : 'read-also';
  return (
    <section className={`read-also read-also--${a.kind === 'news' ? 'rows' : 'list'}`} data-testid={tid} data-kind={a.kind} aria-label={title}>
      <h2 className="inok-heading">{title}</h2>
      {a.kind === 'news'
        ? <IonList>{items.map((x) => <ArticleRow key={x.id} a={x} onSelect={open} mixed />)}</IonList>
        : <ul className="read-also__list">{items.map((x) => (
          <li key={x.id}>
            <a href={`/articles?id=${x.id}`} className="read-also__link" data-testid={`${tid}-${x.id}`} onClick={(e) => { e.preventDefault(); open(x.id); }}>
              {x.subtitle ? `${x.title} — ${x.subtitle}` : x.title}
            </a>
          </li>))}
        </ul>}
    </section>
  );
}
