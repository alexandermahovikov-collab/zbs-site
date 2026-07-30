#!/usr/bin/env python3
"""Section A review — systematic verbatim audit.

For every page type that CONTENT_MAP says is "дословно с оригинала", take each
sentence-ish chunk of OUR built page text and check whether the same chunk exists
in the live original's text (normalized: NBSP/dash/quote/case-insensitive-fold on
punctuation only). Chunks with no live match are printed for manual triage —
they are either legitimately ours (nav/footer/ТЗ strings) or altered/invented.

Run from repo root:
  python3 docs/review_evidence/round6/scripts/secA_verbatim_audit.py [ru|kz]
"""
import os, re, sys, html, json, unicodedata

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))
LIVE = os.path.join(ROOT, 'docs/review_evidence/round6/logs/secA_live')
OURS = os.path.join(ROOT, 'docs/review_evidence/round6/logs/secA_ours')
OUT = os.path.join(ROOT, 'docs/review_evidence/round6/logs')

# page-type -> (our dump file, live dump stem)
PAGES_RU = {
    'home': ('index.txt', 'home_ru'),
    'information': ('information__index.txt', 'information_ru'),
    'servers': ('servers__index.txt', 'servers_ru'),
    'storage': ('storage__index.txt', 'storage_ru'),
    'backup': ('backup__index.txt', 'backup_ru'),
    'about': ('about__index.txt', 'about_ru'),
    'certificates': ('certificates__index.txt', 'certificates_ru'),
    'clients': ('clients__index.txt', 'clients_ru'),
    'vacancies': ('vacancies__index.txt', 'vacancies_ru'),
    'contacts': ('contacts__index.txt', 'contacts_ru'),
    'policy': ('policy__index.txt', 'policy_ru'),
}
PAGES_KZ = {
    'home': ('kz__index.txt', 'home_kz'),
    'information': ('kz__information__index.txt', 'information_kz'),
    'servers': ('kz__servers__index.txt', 'servers_kz'),
    'storage': ('kz__storage__index.txt', 'storage_kz'),
    'backup': ('kz__backup__index.txt', 'backup_kz'),
    'about': ('kz__about__index.txt', 'about_kz'),
    'certificates': ('kz__certificates__index.txt', 'certificates_kz'),
    'clients': ('kz__clients__index.txt', 'clients_kz'),
    'vacancies': ('kz__vacancies__index.txt', 'vacancies_kz'),
    'contacts': ('kz__contacts__index.txt', 'contacts_kz'),
    'policy': ('kz__policy__index.txt', 'policy_kz'),
}

DASHES = dict.fromkeys(map(ord, '‐‑‒–—―−'), '-')
QUOTES = {ord(c): '"' for c in '«»“”„‟″'}
APOS = {ord(c): "'" for c in '‘’ʼ'}


def norm(s):
    s = unicodedata.normalize('NFKC', s)
    s = s.translate(DASHES).translate(QUOTES).translate(APOS)
    s = s.replace(' ', ' ').replace('​', '')
    s = re.sub(r'[\s]+', ' ', s)
    return s.strip().lower()


def loose(s):
    """Even looser: drop all punctuation, for near-match detection."""
    return re.sub(r'[^\w ]+', '', norm(s))


def chunks(text):
    out = []
    for line in text.split('\n'):
        line = line.strip()
        if not line:
            continue
        # split long lines into sentences
        parts = re.split(r'(?<=[.!?;])\s+', line) if len(line) > 220 else [line]
        for p in parts:
            p = p.strip()
            if len(p) >= 28:
                out.append(p)
    return out


def audit(lang):
    pages = PAGES_RU if lang == 'ru' else PAGES_KZ
    report = {}
    for pt, (ourf, livestem) in pages.items():
        op = os.path.join(OURS, ourf)
        lp = os.path.join(LIVE, livestem + '.txt')
        lh = os.path.join(LIVE, livestem + '.html')
        if not os.path.exists(op) or not os.path.exists(lp):
            report[pt] = ['!! missing dump: %s / %s' % (op, lp)]
            continue
        live = open(lp, encoding='utf8').read()
        if os.path.exists(lh):
            raw = open(lh, encoding='utf8').read()
            raw = re.sub(r'<script[\s\S]*?</script>', ' ', raw, flags=re.I)
            raw = re.sub(r'<style[\s\S]*?</style>', ' ', raw, flags=re.I)
            raw = re.sub(r'<br\s*/?>', '\n', raw, flags=re.I)
            raw = re.sub(r'</(li|p|div|h\d)>', '\n', raw, flags=re.I)
            raw = html.unescape(re.sub(r'<[^>]+>', ' ', raw))
            live = live + '\n' + raw
        nl, ll = norm(live), loose(live)
        missing = []
        for c in chunks(open(op, encoding='utf8').read()):
            if norm(c) in nl:
                continue
            if loose(c) in ll:
                missing.append(('PUNCT-ONLY', c))
            else:
                missing.append(('NO-MATCH', c))
        report[pt] = missing
    return report


if __name__ == '__main__':
    lang = sys.argv[1] if len(sys.argv) > 1 else 'ru'
    rep = audit(lang)
    dump = {}
    for pt, items in rep.items():
        print('=' * 78)
        print('###', lang, pt, '-', len(items), 'chunks without an exact live match')
        dump[pt] = []
        for kind, c in items:
            print('  [%s] %s' % (kind, c[:400]))
            dump[pt].append({'kind': kind, 'text': c})
    with open(os.path.join(OUT, 'secA_verbatim_%s.json' % lang), 'w', encoding='utf8') as f:
        json.dump(dump, f, ensure_ascii=False, indent=1)
