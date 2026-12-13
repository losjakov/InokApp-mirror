# fonts/ - the full source faces of the Scripture reader (cloud_49 T10, A-226 (1) / A-228); SIL Open Font License 1.1 (files beside them)
- `GentiumPlus-Regular.ttf` - Gentium Plus 6.200 (SIL International, software.sil.org/gentium) - the Greek text (`grc`) only.
- `Monomakh-Regular.ttf` - Monomakh (The Monomakh Project Authors, github.com/slavonic/Monomakh; the Google Fonts build) - the Church Slavonic
  church-script text (`cs`, `cu-Cyrs`) only; never csg, never the interface (A-228).
The app never ships these whole: `scripts/bible_fonts.py subset` cuts each to the characters of the bundled packs into `src/assets/fonts/`
(a character missing from the face = exit 1, the build is red); `check` proves the shipped subsets still cover the packs.
