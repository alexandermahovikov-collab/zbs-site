#!/usr/bin/env bash
# Lighthouse (mobile, simulated throttling) on a served build, one line of numbers per page.
#   npx astro build --outDir /tmp/lh/dist/zbs-site && (cd /tmp/lh/dist && python3 -m http.server 8812 &)
#   bash scripts/lighthouse.sh http://localhost:8812/zbs-site / /solutions/storage/
# CHROME_PATH: /usr/bin/google-chrome by default; on a Mac "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome".
# Needs lighthouse (npx downloads it if missing). Reports land in ${OUT:-/tmp/lh}/*.json.
# Note: in a container without a GPU, Chrome draws <canvas> in software on the main thread, so the hero effects'
# frames count as long tasks there and TBT/Performance come out far worse than on a real device; judge Performance
# on a machine with a GPU (TZ-01 perf report).
set -euo pipefail
BASE=${1:?base url, e.g. http://localhost:8812/zbs-site}; shift
OUT=${OUT:-/tmp/lh}; mkdir -p "$OUT"
export CHROME_PATH=${CHROME_PATH:-/usr/bin/google-chrome}
for P in "${@:-/}"; do
  N=$(echo "$P" | tr '/' '_')
  npx --yes lighthouse "$BASE$P" --form-factor=mobile --throttling-method=simulate \
    --only-categories=performance,accessibility,best-practices,seo \
    --chrome-flags="--headless=new --no-sandbox" --output=json --output-path="$OUT/lh$N.json" --quiet
  node -e '
    const r = require(process.argv[1]), a = r.audits, m = k => Math.round(a[k].numericValue);
    console.log(process.argv[2].padEnd(28), Object.values(r.categories).map(c => c.id + "=" + Math.round(c.score * 100)).join(" "),
      "| FCP", m("first-contentful-paint"), "LCP", m("largest-contentful-paint"), "TBT", m("total-blocking-time"),
      "CLS", a["cumulative-layout-shift"].numericValue.toFixed(3), "SI", m("speed-index"),
      "| bytes", Math.round(a["total-byte-weight"].numericValue / 1024) + " KB");' "$OUT/lh$N.json" "$P"
done
