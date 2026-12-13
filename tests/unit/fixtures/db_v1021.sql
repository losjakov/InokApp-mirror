-- cloud_49 (T1): a v1.0.21 «inok» database - the own tables' DDL byte for byte from tag v1.0.21 src/data/db/schema.ts:68-81 + meta at schema 14 + rows
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS favourite(code INTEGER PRIMARY KEY, added_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS visited(code INTEGER PRIMARY KEY, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS cache(key TEXT PRIMARY KEY, json TEXT NOT NULL, fetched_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS article(id INTEGER NOT NULL, lang TEXT NOT NULL, kind TEXT, published_at TEXT, json TEXT NOT NULL,
  fetched_at INTEGER NOT NULL, PRIMARY KEY(id, lang));
CREATE INDEX IF NOT EXISTS ix_article_date ON article(lang, published_at);
CREATE TABLE IF NOT EXISTS article_rating(id INTEGER PRIMARY KEY, value INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS comment_hidden(id INTEGER PRIMARY KEY, hidden_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS saved_article(id INTEGER PRIMARY KEY, lang TEXT NOT NULL, json TEXT NOT NULL, saved_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS reading(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, snap TEXT NOT NULL, anchor INTEGER NOT NULL DEFAULT 0,
  frac REAL NOT NULL DEFAULT 0, pct INTEGER NOT NULL DEFAULT 0, started INTEGER NOT NULL DEFAULT 0, finished INTEGER NOT NULL DEFAULT 0,
  dismissed INTEGER NOT NULL DEFAULT 0, opened_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT);
INSERT INTO meta(key, value) VALUES ('fts', 'trigram'), ('schema_version', '14'), ('export_version', 'v1021'), ('install_id', 'fixture-install');
INSERT INTO favourite(code, added_at) VALUES (37, 1765000000000), (98, 1765000001000), (5, 1765000002000);
INSERT INTO visited(code, at) VALUES (37, 1765100000000), (1, 1765100001000);
INSERT INTO article_rating(id, value) VALUES (3641, 5);
INSERT INTO comment_hidden(id, hidden_at) VALUES (901, 1765200000000);
INSERT INTO saved_article(id, lang, json, saved_at) VALUES (3641, 'uk', '{"id":3641,"title":"Бог покликав мене, і я пішов"}', 1765300000000);
INSERT INTO reading(id, kind, snap, anchor, frac, pct, started, finished, dismissed, opened_at) VALUES (3641, 'publications', '{}', 2, 0.5, 40, 1, 0, 0, 1765300000500), (1714, 'news', '{}', 0, 0, 0, 0, 0, 0, 1765300001000);
