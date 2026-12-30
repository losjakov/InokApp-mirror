#!/usr/bin/env python3
"""db_over.py - cloud_52 (SPEC §5 «old -> new data»): the person's rows of an OLD version, and what the new build made of them.

  python3 -I scripts/db_over.py seed <inok.db> <inok_user.db|->      puts one row of every kind the old tables know (v1.0.21: all in inok.db)
  python3 -I scripts/db_over.py rows <inok.db> <inok_user.db|-> <out.json>     every own row (the settings are Preferences: emu_over.sh)
  python3 -I scripts/db_over.py compare <before.json> <after.json>   a line per table; exit 1 when a row is lost or changed
  python3 -I scripts/db_over.py --self-test
The files are the app's own, pulled while it is stopped. The one change that is right: the reader's place moves from id -1 to -2 (A-270).
"""
import json
import os
import sqlite3
import sys
import tempfile

OWN = ['favourite', 'visited', 'article_rating', 'comment_hidden', 'saved_article', 'reading', 'quote', 'quote_comment', 'bookmark']
T = 1796547600000


def snap(i, kind):
    return json.dumps({'id': i, 'kind': kind, 'title': 'Стаття', 'subtitle': None, 'cover': None, 'published_at': '2026-11-01T08:00:00Z', 'site_url': 'https://inok.info/%d/' % i})


PLACE = json.dumps({'id': -1, 'kind': 'bible', 'text': 'cs', 'code': 'Mt', 'slug': 'mt', 'ch': 5})
ANCHOR = json.dumps({'kind': 'scripture', 'text': 'uk', 'book': 'Mt', 'slug': 'mt', 'ch': 5, 'v1': 3, 'v2': 3})
ANCHOR_EN = json.dumps({'kind': 'scripture', 'text': 'en', 'book': 'Mt', 'slug': 'mt', 'ch': 5, 'v1': 13, 'v2': 13})  # with the sign, as 1.0.22 - 1.0.25 kept it (A-316 (3))
FROM = json.dumps({'code': 'Mt', 'ch': 10, 'v': 1})


def bm(i, name, color, scope, book, ch, portion, rule):
    return dict(id=T + i, name=name, color=color, scope=scope, book=book, ch=ch, v=1, created=T, moved_at=T + i, prev=None, portion=portion, rule=rule, day=None, day_from=None)


ROWS = {
    'favourite': [dict(code=37, added_at=T), dict(code=242, added_at=T + 1)],
    'visited': [dict(code=37, at=T), dict(code=111, at=T + 2)],
    'article_rating': [dict(id=1832, value=5)],
    'comment_hidden': [dict(id=77, hidden_at=T)],
    'reading': [dict(id=1832, kind='publication', snap=snap(1832, 'publication'), anchor=6, frac=0.4, pct=37, started=1, finished=0, dismissed=0, opened_at=T),
                dict(id=1700, kind='publication', snap=snap(1700, 'publication'), anchor=9, frac=0, pct=100, started=1, finished=1, dismissed=0, opened_at=T - 5)],
    'quote': [dict(id=1, kind='scripture', created=T, anchor=ANCHOR, akey='over|mt5.3', quoted_text='Блаженні убогі духом', source_title='Український текст УПЦ (blagovist.info)', lang='uk',
                   text_key='uk', removed_mark=0, place='Мф. 5:3', site_url='https://inok.info/bible/mt/5/?r=3-3', sort_key='00005003'),
              dict(id=2, kind='scripture', created=T + 1, anchor=ANCHOR_EN, akey='over|en|mt5.13', quoted_text='¶ Ye are the salt of the earth: but if the salt have lost his savour, wherewith shall it be salted?', source_title='King James Version', lang='en',
                   text_key='en', removed_mark=0, place='Mt. 5:13', site_url='https://inok.info/bible/mt/5/?r=13-13', sort_key='00005013')],
    'quote_comment': [dict(id=1, quote_id=1, created=T, edited=None, text='Перечитати')],
    # the Optina rule = its two bookmarks; and one of the person's own
    'bookmark': [bm(1, 'Євангеліє', 1, 'gospel', 'Mt', 11, 1, 'optina'), bm(2, 'Апостол', 2, 'apostol', 'Act', 5, 2, 'optina'), bm(3, 'З дітьми', 3, None, 'Lk', 2, 0, None)],
}


def columns(db, table):
    return [r[1] for r in db.execute('PRAGMA table_info(%s)' % table)]


def put(db, table, row):
    known = [c for c in columns(db, table) if c in row]
    db.execute('INSERT OR REPLACE INTO %s(%s) VALUES (%s)' % (table, ', '.join(known), ', '.join('?' * len(known))), [row[c] for c in known])


def seed(main, user):
    m = sqlite3.connect(main)
    u = m if user == '-' else sqlite3.connect(user)
    done = []
    for t, rows in ROWS.items():
        if not columns(u, t):
            continue
        for r in rows:
            put(u, t, r)
        done.append('%s %d' % (t, len(rows)))
    if columns(u, 'bookmark'):  # v1.0.24 wrote the reader's place under -1 (kept on the iPhone testers' phones)
        put(u, 'reading', dict(id=-1, kind='bible', snap=PLACE, anchor=9, started=1, opened_at=T + 9))
        done.append('the place -1')
    art = m.execute("SELECT id, lang, json FROM article WHERE json LIKE '%\"body%' ORDER BY id DESC LIMIT 1").fetchone()
    if art:
        put(u, 'saved_article', dict(id=art[0], lang=art[1], json=art[2], saved_at=T))
        done.append('saved_article 1 (%s)' % art[0])
    for d in {m, u}:
        d.commit()
        d.execute('PRAGMA wal_checkpoint(TRUNCATE)')
        d.close()
    print('seeded: ' + ', '.join(done))


def rows(main, user):
    m = sqlite3.connect(main)
    u = m if user == '-' else sqlite3.connect(user)
    u.row_factory = sqlite3.Row
    out = {}
    for t in OWN:
        cols = columns(u, t)
        if cols:
            out[t] = {str(r[cols[0]]): dict(r) for r in u.execute('SELECT * FROM ' + t)}
    return out


def compare(a, b):
    bad = 0
    for t, old in a.items():
        new = b.get(t, {})
        lost, changed, note = [], [], ''
        for k, r in old.items():
            if t == 'reading' and k == '-1':
                n = new.get('-2')
                ok = n and '-1' not in new and n['anchor'] == r['anchor'] and all(json.loads(n['snap'])[x] == json.loads(r['snap'])[x] for x in ('text', 'code', 'ch'))
                note = ', the place -1 -> -2' if ok else ''
                if not ok:
                    lost.append(k)
                continue
            if k not in new:
                lost.append(k)
            else:
                diff = [c for c, v in r.items() if c in new[k] and new[k][c] != v]
                # a publication's words in «Продовжити читання» are put into the app's language (Q19, 1.0.24): the same publication, the place untouched
                if t == 'reading' and diff == ['snap'] and all(json.loads(new[k]['snap'])[x] == json.loads(r['snap'])[x] for x in ('id', 'kind')):
                    note += ', %s: its title in the app\'s language' % k
                elif diff:
                    changed.append('%s (%s)' % (k, ', '.join(diff)))
        bad += len(lost) + len(changed)
        print('%s %s: %d before, %d after%s%s%s' % ('FAIL' if lost or changed else 'ok  ', t, len(old), len(new), note,
              '; LOST ' + ', '.join(lost) if lost else '', '; CHANGED ' + ', '.join(changed) if changed else ''))
    return bad


def self_test():
    with tempfile.TemporaryDirectory() as d:
        m, u = os.path.join(d, 'm.db'), os.path.join(d, 'u.db')
        x = sqlite3.connect(m)
        x.executescript("CREATE TABLE article(id INTEGER, lang TEXT, json TEXT); INSERT INTO article VALUES (5, 'uk', '{\"body\": []}');")
        x.commit()
        y = sqlite3.connect(u)
        for t in OWN:
            keys = list(ROWS[t][0]) if t in ROWS else ['id', 'lang', 'json', 'saved_at']
            y.execute('CREATE TABLE %s(%s)' % (t, ', '.join(c + (' INTEGER PRIMARY KEY' if i == 0 else '') for i, c in enumerate(keys))))
        y.commit()
        seed(m, u)
        a = rows(m, u)
        assert len(a['bookmark']) == 3 and '5' in a['saved_article']
        assert compare(a, a) == 1, 'a place left at -1 is a fault'
        y.execute("UPDATE reading SET id = -2 WHERE id = -1")
        y.commit()
        assert compare(a, rows(m, u)) == 0
        y.execute('DELETE FROM quote')
        y.execute('UPDATE bookmark SET rule = NULL WHERE book = ?', ('Mt',))
        y.commit()
        assert compare(a, rows(m, u)) == 3  # two quotes and the changed rule
    print('db_over self-test: ok')


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['--self-test']:
        self_test()
    elif a[0] == 'seed':
        seed(a[1], a[2])
    elif a[0] == 'rows':
        json.dump(rows(a[1], a[2]), open(a[3], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    elif a[0] == 'compare':
        sys.exit(1 if compare(*(json.load(open(f, encoding='utf-8')) for f in a[1:3])) else 0)
    else:
        sys.exit(__doc__)
