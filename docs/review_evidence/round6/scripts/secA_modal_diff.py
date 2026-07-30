#!/usr/bin/env python3
"""Section A review — extract the live Tilda vendor-modal HTML for the /information
portfolio (RU + KZ) into normalized plain text, and diff it against our dictionaries.

Run from repo root:
  python3 docs/review_evidence/round6/scripts/secA_modal_diff.py
"""
import json, os, re, html, difflib, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))
LIVE = os.path.join(ROOT, 'docs/review_evidence/round6/logs/secA_live')
OUT = os.path.join(ROOT, 'docs/review_evidence/round6/logs/secA_modals')
os.makedirs(OUT, exist_ok=True)


def live_modals(html_path):
    """Return {VENDORNAME: normalized_text} for every t786__product-full block."""
    src = open(html_path, encoding='utf8').read()
    out = {}
    for m in re.finditer(r'class="t786__product-full js-product"[\s\S]*?<!--\.prod-full-->', src):
        blk = m.group(0)
        tm = re.search(r'js-product-name">\s*([^<]+?)\s*</div>', blk)
        dm = re.search(r'class="t786__descr[^"]*">\s*<div[^>]*>([\s\S]*?)</div>\s*</div>', blk)
        if not tm or not dm:
            continue
        out[tm.group(1).strip()] = normalize(dm.group(1))
    return out


def normalize(frag):
    """HTML fragment -> plain text, one logical line per block/list item."""
    s = frag
    s = re.sub(r'<br\s*/?>', '\n', s, flags=re.I)
    s = re.sub(r'</(li|p|div|ul|ol|h\d)>', '\n', s, flags=re.I)
    s = re.sub(r'<li[^>]*>', '', s, flags=re.I)
    s = re.sub(r'<[^>]+>', '', s)
    s = html.unescape(s)
    s = s.replace(' ', ' ')
    lines = [re.sub(r'[ \t]+', ' ', l).strip() for l in s.split('\n')]
    lines = [l for l in lines if l]
    return '\n'.join(lines)


def ours(lang, page, vendor_name):
    d = json.load(open(os.path.join(ROOT, 'src/content/%s.json' % lang), encoding='utf8'))
    for it in d['pages'][page]['portfolio']['items']:
        if it['name'].upper() == vendor_name.upper():
            return it['modal']
    return None


def report(tag, live_txt, our_txt):
    lf = os.path.join(OUT, tag + '.live.txt')
    of = os.path.join(OUT, tag + '.ours.txt')
    open(lf, 'w', encoding='utf8').write(live_txt)
    open(of, 'w', encoding='utf8').write(our_txt)
    same = live_txt == our_txt
    print('=' * 78)
    print(tag, 'IDENTICAL' if same else 'DIFFERS',
          '(live %d chars / ours %d chars)' % (len(live_txt), len(our_txt)))
    if not same:
        # word-level diff so single-character/punctuation deltas are visible
        d = difflib.unified_diff(live_txt.split('\n'), our_txt.split('\n'),
                                 'LIVE', 'OURS', lineterm='', n=0)
        txt = '\n'.join(d)
        print(txt)
        open(os.path.join(OUT, tag + '.diff.txt'), 'w', encoding='utf8').write(txt)
    return same


if __name__ == '__main__':
    for lang, suffix, page in (('ru', 'ru', 'information'), ('kz', 'kz', 'information')):
        path = os.path.join(LIVE, 'information_%s.html' % suffix)
        if not os.path.exists(path):
            print('missing', path); continue
        lm = live_modals(path)
        print('### live modals on information_%s: %s' % (suffix, list(lm)))
        for vendor in ('DNSSENSE', 'THALES'):
            if vendor not in lm:
                print('!! vendor %s absent from live %s' % (vendor, suffix)); continue
            o = ours(lang, page, vendor)
            if o is None:
                print('!! vendor %s absent from our %s dict' % (vendor, lang)); continue
            report('%s_%s' % (vendor.lower(), lang), lm[vendor], o)
