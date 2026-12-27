How the lists of the Scripture search and of the parallel places were made (CD, sessions S507-S517; cloud_52 T9, A-286 / A-287 / A-289).
DOCUMENTS, never run by the build: they read CD's own folders and dictionaries. The build takes the finished lists from the site
(`bible/manifest` `data`, `scripts/bundle_bible.mjs`). Sources and licences: `public/licenses/NOTICE-bible-data.txt`.
- `S515_*.py`, `S515_vocab.mjs`: the word forms (`forms_<text>`) - `S515_all6.py` runs the rest; `*_list1.txt`, `S515_refl.json` = the hand decisions.
- `titla_make.mjs`, `titla_make2.mjs`, `a279_titla.py`: the words under a titlo; a runnable check over our fixtures = `scripts/bible_titla.mjs`.
- `a287_make_parallels.py` with `prefer.txt`, `exclusions.txt`: the parallel places.
