#!/usr/bin/env bash
# Runs every test against a local copy of the site.   bash tests/run-all.sh   (from the project folder)
# Needs: node, and Playwright with a browser (cd tests && npm install && npx playwright install chromium).
# The tests use the live YouTube feeds for the sample channels, so they need an internet connection.
set -u
cd "$(dirname "$0")/.."
export PORT="${PORT:-3111}"
export BASE_URL="http://localhost:$PORT"
OUT="tests/out"; mkdir -p "$OUT"

node dev-server.js >/dev/null 2>&1 & SERVER=$!
trap 'kill $SERVER 2>/dev/null; rm -rf .data' EXIT
sleep 1; rm -rf .data

seed() { curl -s -X PUT "$BASE_URL/api/config" -H 'content-type: application/json' -d @tests/seed.json >/dev/null; }
bad=0

echo "== unit: rules"
node tests/unit/rules.test.mjs 2>&1 | grep -v "Warning\|Reparsing\|eliminate\|trace-warn" | tail -3 || true
node tests/unit/rules.test.mjs >/dev/null 2>&1 || bad=$((bad+1))
echo "== unit: descriptions"
node tests/unit/explain.test.mjs 2>&1 | grep -v "Warning\|Reparsing\|eliminate\|trace-warn" | tail -8
node tests/unit/explain.test.mjs >/dev/null 2>&1 || bad=$((bad+1))

echo "== unit: habits"
node tests/unit/habits.test.mjs 2>&1 | grep -v "^PASS" | tail -8
node tests/unit/habits.test.mjs >/dev/null 2>&1 || bad=$((bad+1))
echo "== unit: search"
node tests/unit/fuzzy.test.mjs 2>&1 | grep -v "^PASS" | tail -8
node tests/unit/fuzzy.test.mjs >/dev/null 2>&1 || bad=$((bad+1))

for f in core pages suggest habits features search-and-states break-scenes player-options narration motion playlists alignment widescreen refinements; do
  echo; echo "== ui: $f"; seed
  log=$(node "tests/ui/$f.test.js" "$OUT" 2>&1)
  echo "$log" | grep -E "FAIL|PASSED|FAILED|checks pass|AUDIT" | head -20
  echo "   ($(echo "$log" | grep -c '^PASS') checks passed)"
  if echo "$log" | grep -q "FAIL"; then bad=$((bad+1)); fi
done
echo; if [ "$bad" -eq 0 ]; then echo "ALL TEST FILES PASSED"; else echo "$bad TEST FILE(S) HAD FAILURES"; fi
exit $bad
