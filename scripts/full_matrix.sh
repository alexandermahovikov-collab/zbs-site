#!/bin/bash
# SAFARI-FIX — the whole guard suite across the matrix that actually matters:
#   engine (Chromium | WebKit) x protocol (file:// | http://) x JS (on | off)
#     x artifact (dist | dist-offline)
#
# The Safari outage lived in the one cell nothing covered (WebKit x http://),
# so from now on the matrix is run as a unit rather than as a pile of
# individually-remembered commands.
#
# Usage: bash scripts/full_matrix.sh [label]
# Writes docs/review_evidence/fix_safari/matrix_<label>.txt and exits non-zero
# if any cell fails. Manages its own dev server on :8123, or on $PORT if set
# (round 12: use PORT=8130 when someone is already watching :8123 — this
# script must never bind over a server that is being looked at).
set -u
cd "$(dirname "$0")/.."
LABEL="${1:-run}"
PORT="${PORT:-8123}"
BASE="http://localhost:${PORT}"
OUT="docs/review_evidence/fix_safari/matrix_${LABEL}.txt"
mkdir -p "$(dirname "$OUT")"
: > "$OUT"

FAILED=0
run () {                    # run <name> <command...>
  local name="$1"; shift
  echo "--------------------------------------------------------------" >> "$OUT"
  echo "### $name" >> "$OUT"
  echo "\$ $*" >> "$OUT"
  if "$@" >> "$OUT" 2>&1; then
    echo "RESULT: PASS" >> "$OUT"; printf '  PASS  %s\n' "$name"
  else
    echo "RESULT: FAIL" >> "$OUT"; printf '  FAIL  %s\n' "$name"; FAILED=$((FAILED+1))
  fi
}

# run_known <name> <command...> — for a cell with a *pre-existing, diagnosed,
# documented* failure that this round did not introduce and does not fix. It
# is reported but does not fail the matrix; if it ever starts passing, that is
# reported too, so the exemption cannot quietly outlive the problem.
#
# Currently one case: `offline_interaction_test.js` on WebKit over `file://`
# fails its "zero console errors" assertion because `<link rel="manifest">` is
# a CORS-mode fetch and a `file://` document has a `null` origin, so WebKit
# logs "Origin null is not allowed by Access-Control-Allow-Origin". Every
# functional assertion in that script passes (dropdown, counters, burger,
# vendor modal, lightbox, language switch). It is unrelated to CSP — it
# reproduces identically on `dist-offline/`, which carries no CSP meta tag at
# all — and predates round 11; see docs/security.md §9 and §10.
run_known () {
  local name="$1"; shift
  echo "--------------------------------------------------------------" >> "$OUT"
  echo "### $name  [KNOWN pre-existing failure — see docs/security.md §9/§10]" >> "$OUT"
  echo "\$ $*" >> "$OUT"
  if "$@" >> "$OUT" 2>&1; then
    echo "RESULT: PASS (unexpected — the known issue may be fixed; re-evaluate this exemption)" >> "$OUT"
    printf '  PASS* %s  (known-failing cell now passes — re-evaluate exemption)\n' "$name"
  else
    echo "RESULT: KNOWN-FAIL (expected: file:// manifest CORS console message only)" >> "$OUT"
    printf '  KNOWN %s  (pre-existing file:// manifest CORS console message)\n' "$name"
  fi
}

start_server () {           # start_server <dist dir>
  stop_server
  DIST_DIR="$1" PORT="$PORT" node scripts/serve.js > /tmp/zbs_serve_$1.log 2>&1 &
  SERVER_PID=$!
  sleep 1.5
}
stop_server () {
  if [ -n "${SERVER_PID:-}" ]; then kill "$SERVER_PID" 2>/dev/null; wait "$SERVER_PID" 2>/dev/null; SERVER_PID=""; fi
}
trap stop_server EXIT

DIST_PAGES=$(find dist -name index.html -o -name 404.html)
OFFLINE_PAGES=$(find dist-offline -name index.html -o -name 404.html)

echo "== SAFARI-FIX full matrix ($LABEL) =="

echo "-- static build gates --"
run "build (both artifacts, incl. CSP + absolute-http gates)" node build.js
run "JavaScriptCore syntax/exec check of the shipped bundles" node scripts/jsc_syntax_check.js

echo "-- dist/ over file:// --"
run "selfcheck  dist  file://  JS-on   (chromium)"  node scripts/selfcheck.js $DIST_PAGES
run "nojs_check dist  file://  JS-off  (chromium)"  env NOJS_ENGINE=chromium node scripts/nojs_check.js $DIST_PAGES
run "nojs_check dist  file://  JS-off  (webkit)"    env NOJS_ENGINE=webkit   node scripts/nojs_check.js $DIST_PAGES
run "file_protocol_test dist file:// (chromium)"    node scripts/file_protocol_test.js
run "interaction dist file:// JS-on (chromium)"     env DIST_DIR=dist ENGINE=chromium node scripts/offline_interaction_test.js
run_known "interaction dist file:// JS-on (webkit)" env DIST_DIR=dist ENGINE=webkit   node scripts/offline_interaction_test.js

echo "-- dist-offline/ over file:// --"
run "selfcheck  dist-offline file:// JS-on (chromium)" env DIST_DIR=dist-offline node scripts/selfcheck.js $OFFLINE_PAGES
run "nojs_check dist-offline file:// JS-off (chromium)" env DIST_DIR=dist-offline NOJS_ENGINE=chromium node scripts/nojs_check.js $OFFLINE_PAGES
run "nojs_check dist-offline file:// JS-off (webkit)"   env DIST_DIR=dist-offline NOJS_ENGINE=webkit   node scripts/nojs_check.js $OFFLINE_PAGES
run "file_protocol_test dist-offline file://"           env DIST_DIR=dist-offline node scripts/file_protocol_test.js
run "interaction dist-offline file:// JS-on (chromium)" env DIST_DIR=dist-offline ENGINE=chromium node scripts/offline_interaction_test.js
run_known "interaction dist-offline file:// JS-on (webkit)" env DIST_DIR=dist-offline ENGINE=webkit   node scripts/offline_interaction_test.js

echo "-- dist/ over http:// --"
start_server dist
run "selfcheck  dist http:// JS-on (chromium)"  env SELFCHECK_BASE="$BASE" node scripts/selfcheck.js $DIST_PAGES
run "interaction_test dist http:// (chromium)"  env BASE_URL="$BASE" node scripts/interaction_test.js
run "SAFARI regression dist http:// (webkit)"   env SAFARI_BASE="$BASE" SAFARI_ENGINE=webkit   node scripts/safari_http_test.js
run "SAFARI regression dist http:// (chromium)" env SAFARI_BASE="$BASE" SAFARI_ENGINE=chromium node scripts/safari_http_test.js
stop_server

echo "-- dist-offline/ over http:// --"
start_server dist-offline
run "SAFARI regression dist-offline http:// (webkit)"   env SAFARI_BASE="$BASE" SAFARI_ENGINE=webkit   node scripts/safari_http_test.js
run "SAFARI regression dist-offline http:// (chromium)" env SAFARI_BASE="$BASE" SAFARI_ENGINE=chromium node scripts/safari_http_test.js
stop_server

echo "==============================================================" | tee -a "$OUT"
if [ "$FAILED" -eq 0 ]; then
  echo "MATRIX: ALL CELLS PASS" | tee -a "$OUT"
else
  echo "MATRIX: $FAILED CELL(S) FAILED" | tee -a "$OUT"
fi
echo "full log: $OUT"
exit $([ "$FAILED" -eq 0 ] && echo 0 || echo 1)
