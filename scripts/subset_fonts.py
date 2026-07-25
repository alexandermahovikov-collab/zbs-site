#!/usr/bin/env python3
"""Subset every GillSansNova .woff in a directory down to the glyphs the
site actually needs, emitting subsetted .woff2 (primary) and .woff
(fallback) files in place.

B4 (review round 1): the three non-cached webfonts loaded sequentially
after site.css were named as one of the two concrete root causes of the
Performance shortfall (75-90 vs the required >=95). The fonts ship with
full multi-script character sets (the vendor's Cyrillic+Latin+extras
superset); this site only ever renders Basic Latin (RU/EN/KZ Latin
loanwords + markup punctuation), the standard Cyrillic block (which
already covers every Kazakh-specific letter -- ә ғ қ ң ө ұ ү і һ all sit
inside U+0400-04FF, no separate Cyrillic Extended block needed), and a
handful of typographic symbols actually used in the content dictionaries
(copyright sign, guillemets, em/en dash, curly quotes, section sign,
trademark, numero sign) plus a couple of safety-net symbols that would
be a genuine content bug to need and not have (ellipsis, tenge sign).

Usage: subset_fonts.py <fonts-dir>
Requires: fonttools (already a project dependency for woff_to_woff2.py).
"""
import os
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

# Basic Latin (space through tilde) + full standard Cyrillic block
# (covers RU and every Kazakh-specific letter) + explicit extras seen in
# src/content/*.json plus a small safety margin.
UNICODES = list(range(0x0020, 0x007F)) + list(range(0x0400, 0x0500)) + [
    0x00A9,  # ©
    0x00AB, 0x00BB,  # « »
    0x2011,  # non-breaking hyphen
    0x2013, 0x2014,  # – —
    0x201C, 0x201D,  # " "
    0x2026,  # … (safety: not currently used, cheap to include)
    0x2116,  # №
    0x2122,  # ™
    0x20B8,  # ₸ (safety: KZT tenge sign, not currently used)
]


def subset_one(src_woff):
    base = src_woff[:-5]  # strip '.woff'
    for flavor, ext in (('woff2', '.woff2'), ('woff', '.woff')):
        font = TTFont(src_woff)
        options = subset.Options()
        options.flavor = flavor
        options.layout_features = ['*']  # keep all OpenType features (kerning etc.)
        options.name_IDs = ['*']
        options.notdef_outline = True
        options.recalc_bounds = True
        options.recalc_timestamp = False
        subsetter = subset.Subsetter(options=options)
        subsetter.populate(unicodes=UNICODES)
        subsetter.subset(font)
        # Belt-and-suspenders: options.flavor should propagate to the
        # font during subset(), but explicitly setting it on the
        # TTFont itself (same as woff_to_woff2.py's plain recompress
        # script) guarantees save() actually emits the requested
        # container format instead of silently keeping WOFF1 framing.
        font.flavor = flavor
        out_path = base + ext
        font.save(out_path)
        os.chmod(out_path, 0o644)
        size = os.path.getsize(out_path)
        yield ext, size


def main():
    if len(sys.argv) != 2:
        print('usage: subset_fonts.py <fonts-dir>', file=sys.stderr)
        sys.exit(1)
    d = sys.argv[1]
    total_before = 0
    total_after = 0
    for f in sorted(os.listdir(d)):
        if not f.endswith('.woff'):
            continue
        src = os.path.join(d, f)
        before = os.path.getsize(src)
        total_before += before
        results = list(subset_one(src))
        after_woff2 = next(size for ext, size in results if ext == '.woff2')
        total_after += after_woff2
        sizes = ', '.join(f'{ext} {size}B' for ext, size in results)
        print(f'  {f}: {before}B -> {sizes}')
    print(f'Total (woff2): {total_before}B -> {total_after}B ({100 - round(100 * total_after / total_before)}% smaller)')


if __name__ == '__main__':
    main()
