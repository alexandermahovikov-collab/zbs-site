#!/bin/bash
# SAFARI-FIX: Lighthouse spot-check over 3 pages (home RU, about EN, certificates KZ).
# Usage: scripts/lh_spot.sh <label>   -> writes docs/review_evidence/fix_safari/lh_<label>_*.json
# Requires `node scripts/serve.js &` already running on :8123 (or on $PORT).
set -u
LABEL="${1:-run}"
PORT="${PORT:-8123}"
OUT="docs/review_evidence/fix_safari"
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
export CHROME_PATH
mkdir -p "$OUT"

run_one () {
  local url="$1" name="$2"
  npx --no-install lighthouse "$url" \
    --form-factor=mobile --screenEmulation.mobile=true \
    --throttling-method=simulate \
    --only-categories=performance,best-practices,seo,accessibility \
    --output=json --output-path="$OUT/lh_${LABEL}_${name}.json" \
    --chrome-flags="--headless=new --no-sandbox" --quiet 2>/dev/null
  node -e "
    const r=require('./$OUT/lh_${LABEL}_${name}.json');
    const c=r.categories;
    const s=k=>c[k]?Math.round(c[k].score*100):'-';
    console.log('${name}'.padEnd(18), 'perf', s('performance'), ' bp', s('best-practices'), ' seo', s('seo'), ' a11y', s('accessibility'));
  "
}

echo "== Lighthouse spot ($LABEL) =="
run_one "http://localhost:${PORT}/"                  home_ru
run_one "http://localhost:${PORT}/en/about/"         about_en
run_one "http://localhost:${PORT}/kz/certificates/"  certificates_kz
