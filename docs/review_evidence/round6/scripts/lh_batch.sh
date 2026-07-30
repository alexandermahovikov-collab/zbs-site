#!/bin/bash
# Round 6 — Lighthouse mobile, all 36 pages, batches of 6, appended to file after each batch.
cd "/Users/alexandrmakhovikov/Claude Workspace/Coding Projects/zbs_site" || exit 1
OUT=docs/review_evidence/round6/logs/lighthouse_r6.tsv
RAW=docs/review_evidence/round6/logs/lh_raw
mkdir -p "$RAW"
export CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

PATHS=(
  "/" "/information/" "/servers/" "/storage/" "/backup/" "/data-protection/"
  "/about/" "/certificates/" "/clients/" "/vacancies/" "/contacts/" "/policy/"
  "/kz/" "/kz/information/" "/kz/servers/" "/kz/storage/" "/kz/backup/" "/kz/data-protection/"
  "/kz/about/" "/kz/certificates/" "/kz/clients/" "/kz/vacancies/" "/kz/contacts/" "/kz/policy/"
  "/en/" "/en/information/" "/en/servers/" "/en/storage/" "/en/backup/" "/en/data-protection/"
  "/en/about/" "/en/certificates/" "/en/clients/" "/en/vacancies/" "/en/contacts/" "/en/policy/"
)

if [ ! -f "$OUT" ]; then
  printf "page\tperf\ta11y\tbp\tseo\tlcp_s\tcls\ttbt_ms\tfcp_s\n" > "$OUT"
fi

i=0
for p in "${PATHS[@]}"; do
  i=$((i+1))
  slug=$(echo "$p" | sed 's#^/##; s#/$##; s#/#_#g'); [ -z "$slug" ] && slug="home"
  # skip if already recorded (resume-safe)
  if cut -f1 "$OUT" | grep -qxF "$p"; then echo "skip $p"; continue; fi
  npx lighthouse "http://localhost:8123$p" \
    --form-factor=mobile --screenEmulation.mobile=true \
    --throttling-method=simulate --quiet \
    --output=json --output-path="$RAW/$slug.json" \
    --chrome-flags="--headless=new --no-sandbox --disable-gpu" >/dev/null 2>&1
  if [ -f "$RAW/$slug.json" ]; then
    python3 - "$RAW/$slug.json" "$p" "$OUT" <<'PY'
import json,sys
f,page,out=sys.argv[1],sys.argv[2],sys.argv[3]
d=json.load(open(f))
c=d["categories"]; a=d["audits"]
def s(k):
    v=c[k]["score"]
    return round(v*100) if v is not None else "n/a"
def num(k,div=1):
    v=a[k]["numericValue"]
    return round(v/div,2) if v is not None else "n/a"
row=[page,str(s("performance")),str(s("accessibility")),str(s("best-practices")),str(s("seo")),
     str(num("largest-contentful-paint",1000)),str(round(a["cumulative-layout-shift"]["numericValue"],4)),
     str(round(a["total-blocking-time"]["numericValue"])),str(num("first-contentful-paint",1000))]
open(out,"a").write("\t".join(row)+"\n")
print("done",page,row[1:5])
PY
  else
    printf "%s\tFAILED\t-\t-\t-\t-\t-\t-\t-\n" "$p" >> "$OUT"
    echo "FAILED $p"
  fi
  if [ $((i % 6)) -eq 0 ]; then echo "=== batch $((i/6)) written ($i/36) ==="; fi
done
echo "ALL DONE"
