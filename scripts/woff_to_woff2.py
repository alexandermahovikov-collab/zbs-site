#!/usr/bin/env python3
"""Losslessly recompress every .woff in a directory to .woff2 alongside it.
Same font tables/outlines/hinting — only the container compression changes
(WOFF2's brotli compression is simply denser than WOFF's zlib). Requires
`fonttools` + `brotli` (pip install fonttools brotli).
"""
import os
import sys
from fontTools.ttLib import TTFont

def main():
    if len(sys.argv) != 2:
        print("usage: woff_to_woff2.py <fonts-dir>", file=sys.stderr)
        sys.exit(1)
    d = sys.argv[1]
    for f in sorted(os.listdir(d)):
        if not f.endswith('.woff'):
            continue
        src = os.path.join(d, f)
        dst = src[:-5] + '.woff2'
        font = TTFont(src)
        font.flavor = 'woff2'
        font.save(dst)
        os.chmod(dst, 0o644)
        print(f"  {f} -> {os.path.basename(dst)} ({os.path.getsize(src)} -> {os.path.getsize(dst)} bytes)")

if __name__ == '__main__':
    main()
