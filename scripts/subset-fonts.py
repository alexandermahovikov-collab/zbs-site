#!/usr/bin/env python3
"""Subset the site font (Alegreya Sans, SIL OFL) to the scripts the site uses.

The full fonts (scripts/fonts-src/*.woff2, as published upstream, ~61 KB each) carry Greek, Vietnamese and other
Latin extensions the site never shows. The served copies (public/assets/fonts/, same file names, so the @font-face
URLs in src/styles/site.css stay as they are) keep:
  Basic Latin, Latin-1, Latin Extended-A, all of Cyrillic (Russian and Kazakh letters), general punctuation
  («» „“ — – … • ‑ ‰), № ™ ₸ ₽ €, arrows, the math signs the copy uses (− × ≈ ≤ ≥ √ ∞)
and every OpenType layout feature (lnum — the site's lining figures —, kern, liga, locl, frac, tnum …), hinting
included, so the text renders exactly as with the full font.

  python3 scripts/subset-fonts.py               # write public/assets/fonts/*.woff2 from scripts/fonts-src/
  python3 scripts/subset-fonts.py --check DIR   # also fail if a built page (DIR, e.g. dist) or bundle uses a
                                                # character the subset lacks but the full font has
Needs fontTools + brotli (pip install fonttools brotli). Idempotent: the same input gives the same output.
"""
import glob, html, os, re, sys
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'scripts', 'fonts-src')
OUT = os.path.join(ROOT, 'public', 'assets', 'fonts')
RANGES = [
    (0x0020, 0x007E), (0x00A0, 0x017F), (0x0192, 0x0192), (0x02C6, 0x02DD), (0x0300, 0x0301),
    (0x0400, 0x04FF),
    (0x2010, 0x2027), (0x2030, 0x203A), (0x2044, 0x2044),
    (0x20AC, 0x20AC), (0x20B8, 0x20B8), (0x20BD, 0x20BD), (0x2116, 0x2116), (0x2122, 0x2122),
    (0x2190, 0x2193), (0x2212, 0x2212), (0x221A, 0x221A), (0x221E, 0x221E), (0x2248, 0x2248), (0x2260, 0x2260),
    (0x2264, 0x2265),
]
UNICODES = sorted({cp for a, b in RANGES for cp in range(a, b + 1)})


def build():
    for src in sorted(glob.glob(os.path.join(SRC, 'alegreya-sans-*.woff2'))):
        out = os.path.join(OUT, os.path.basename(src))
        opts = subset.Options()
        opts.flavor = 'woff2'
        opts.layout_features = ['*']      # keep every feature: lnum, kern, liga, locl, frac, tnum, …
        opts.name_IDs = ['*']             # keep the licence and names (OFL)
        opts.name_languages = ['*']
        opts.notdef_outline = True
        opts.hinting = True
        font = subset.load_font(src, opts)
        s = subset.Subsetter(opts)
        s.populate(unicodes=UNICODES)
        s.subset(font)
        subset.save_font(font, out, opts)
        print('%-28s %6d -> %6d bytes' % (os.path.basename(src), os.path.getsize(src), os.path.getsize(out)))


def check(dist):
    full = set(TTFont(os.path.join(SRC, 'alegreya-sans-400.woff2')).getBestCmap())
    kept = set(TTFont(os.path.join(OUT, 'alegreya-sans-400.woff2')).getBestCmap())
    used = set()
    for f in glob.glob(os.path.join(dist, '**', '*'), recursive=True):
        if not re.search(r'\.(html|js|css)$', f):
            continue
        with open(f, encoding='utf-8', errors='ignore') as h:
            used |= {ord(c) for c in html.unescape(h.read())}
    lost = sorted(cp for cp in used if cp in full and cp not in kept)
    if lost:
        print('MISSING from the subset (present in the full font):', ' '.join('U+%04X %s' % (cp, chr(cp)) for cp in lost))
        sys.exit(1)
    outside = sorted(cp for cp in used if cp > 0x7E and cp not in full)
    print('check ok: %d characters used, all in the subset%s' % (len(used), (
        '; not in the font at all (fall back as before): ' + ' '.join('U+%04X' % cp for cp in outside)) if outside else ''))


if __name__ == '__main__':
    build()
    if '--check' in sys.argv:
        check(sys.argv[sys.argv.index('--check') + 1])
