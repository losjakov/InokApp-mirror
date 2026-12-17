import { IonContent, IonIcon, IonPage } from '@ionic/react';
import { StartBookmarks } from '@/components/bible/Bookmarks';
import { FEATURES_1024 } from '@/app/features1024';
import { bookOutline, chevronForward } from 'ionicons/icons';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BIBLE_PATH } from '@/app/nav';
import { AllLink } from '@/components/AllLink';
import { PageHeader } from '@/components/PageHeader';
import { Busy } from '@/components/Busy';
import { ShareFooter } from '@/components/ShareFooter';
import { ScriptureSearch } from '@/components/bible/ScriptureSearch';
import { useIntros, useManifest } from '@/components/bible/useBible';
import { bookBySlug, chapterPath, refLabel } from '@/data/bible/refs';
import { getBiblePlace, type BiblePlace } from '@/data/bible/place';
import type { BibleBook, BookGroup } from '@/data/bible/types';
import { SITE_URL } from '@/data/api/client';
import { siteUrl } from '@/native/intents';
import { tCount } from '@/i18n';
import { useApp } from '@/state/AppContext';
import { useReaderSettings } from '@/state/readerSettings';

const GROUPS: readonly BookGroup[] = ['gospel', 'apostol', 'rev'];

/**
 * cloud_49 T8 (A-220): «Святе Письмо» = the site's /bible/: the 27 books of the New Testament in the canon's three groups (the manifest's
 * `group`; names `names[lang].long`, the chapter count) - all from the bundled manifest, so the whole screen works without a network.
 * T13: «Продовжити читання» first, where one stopped in the reader (text + book + chapter + verse).
 */
export function BiblePage() {
  const { t, lang } = useApp();
  const m = useManifest();
  return (
    <IonPage>
      <PageHeader title={t('scripture.title')} />
      <IonContent>
        <div className="bible" data-testid="bible-books">
          {!m ? <div className="bible__wait"><Busy /></div> : (
            <ScriptureSearch books={<>
              <ContinueBible />
              {FEATURES_1024.bookmarks && <StartBookmarks />}
              {GROUPS.map((g) => (
                <section key={g} className="bible__group" aria-labelledby={`bg-${g}`} data-testid={`bible-group-${g}`}>
                  <h2 id={`bg-${g}`} className="list-heading bible__gh">{t(`scripture.group_${g}`)}</h2>
                  <ul className="bible__books">
                    {m.books.filter((b) => b.group === g).sort((a, b) => a.ord - b.ord).map((b) => (
                      <li key={b.code}>
                        <Link className="bible__book" to={`/bible/${b.slug}`} data-testid={`bible-book-${b.slug}`}>
                          <span className="bible__bname">{b.names[lang].long}</span>
                          <span className="bible__bn">{tCount(t, lang, 'scripture.chapters_n', b.chapters)}</span>
                          <IonIcon icon={chevronForward} aria-hidden="true" className="bible__chev" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              <ShareFooter title={t('scripture.title')} url={siteUrl(`${SITE_URL}bible/`, lang)} />
            </>} />
          )}
        </div>
      </IonContent>
    </IonPage>
  );
}

/** A-247: the search above the books (hidden by the version flag until the search is whole) */

/** T13: the reader's place as ONE card (the articles' continue look): «Продовжити читання» + «Мф. 5:12 · Українська» */
export function ContinueBible({ testId = 'bible-continue' }: { testId?: string }) {
  const { t, lang, db } = useApp();
  const m = useManifest();
  const navigate = useNavigate();
  const [p, setP] = useState<BiblePlace | null>(null);
  useEffect(() => { let on = true; if (db) void getBiblePlace(db).then((x) => { if (on) setP(x); }); return () => { on = false; }; }, [db]);
  const [rs] = useReaderSettings(lang);
  const book = p && m ? m.books.find((b) => b.code === p.code) : null;
  if (!p || !book || !rs) return null;
  // A-266: the place gives only book, chapter, verse; the card names the texts the person reads NOW (their «Аа» opens it)
  const name = [rs.text, rs.second].filter(Boolean).map((x) => t(`scripture.name_${x}`)).join(' + ');
  return (
    <section className="continue" data-testid={testId} aria-labelledby={`${testId}-h`}>
      <div className="continue__head"><h2 className="continue__h" id={`${testId}-h`}>{t('reading.continue')}</h2></div>
      <div className="continue__card">
        <button type="button" className="continue__open" data-testid={`${testId}-open`}
          onClick={() => navigate(chapterPath(book.slug, p.ch), { state: { v: p.v } })}>
          <span className="bible__cicon"><IonIcon icon={bookOutline} aria-hidden="true" /></span>
          <span className="continue__text">
            <span className="continue__title">{refLabel(book, lang, p.ch, [[p.v, p.v]])}</span>
            <span className="bible__csub">{book.names[lang].long} · {name}</span>
          </span>
        </button>
      </div>
    </section>
  );
}

/** cloud_49 T8: a book = the site's /bible/<slug>/: the chapter tiles and «Про книгу» (the bundled intro pack) */
export function BibleBookPage() {
  const { t, lang } = useApp();
  const { slug = '' } = useParams();
  const m = useManifest();
  const intro = useIntros();
  const book: BibleBook | undefined = m ? bookBySlug(m, slug) : undefined;
  const paras = book && intro ? (intro[book.code]?.[lang] ?? intro[book.code]?.uk)?.paras ?? [] : [];
  return (
    <IonPage>
      <PageHeader title={book ? book.names[lang].long : t('scripture.title')} />
      <IonContent>
        <div className="bible" data-testid="bible-book" data-book={book?.code}>
          {!m ? <div className="bible__wait"><Busy /></div> : !book ? null : (
            <ScriptureSearch book={book} books={<>
              <AllLink to={BIBLE_PATH} label={t('scripture.all_books')} testId="all-books"><h2 className="list-heading bible__gh">{t('scripture.chapters')}</h2></AllLink>
              <ul className="bible__tiles" aria-label={t('scripture.chapters')}>
                {Array.from({ length: book.chapters }, (_, i) => i + 1).map((n) => (
                  <li key={n}><Link className="bible__tile" to={chapterPath(book.slug, n)} aria-label={t('scripture.chapter_of', { book: book.names[lang].long, n })}
                    data-testid={`bible-ch-${n}`}>{n}</Link></li>
                ))}
              </ul>
              {paras.length > 0 && (
                <section className="bible__about" aria-labelledby="bible-about-h" data-testid="bible-about">
                  <h2 id="bible-about-h" className="list-heading bible__gh">{t('scripture.about_book')}</h2>
                  {paras.map((p, i) => <p key={i}>{p}</p>)}
                </section>
              )}
              <ShareFooter title={book.names[lang].long} url={siteUrl(`${SITE_URL}bible/${book.slug}/`, lang)} />
            </>} />
          )}
        </div>
      </IonContent>
    </IonPage>
  );
}
