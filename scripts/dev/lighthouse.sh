#!/usr/bin/env bash
# Lighthouse (default mobile emulation) for one URL: performance, accessibility, best practices, SEO.
# Usage: scripts/dev/lighthouse.sh <url> <out-dir> [name]
# Writes <out-dir>/<name>.report.json and prints the four scores. Needs the app running (next start).
set -euo pipefail
export PATH="$HOME/.local/node/bin:$PATH"
URL="${1:?url}"; OUT="${2:?out dir}"; NAME="${3:-lighthouse}"
export CHROME_PATH="${CHROME_PATH:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
mkdir -p "$OUT"
npx --yes lighthouse "$URL" \
  --only-categories=performance,accessibility,best-practices,seo \
  --chrome-flags="--headless=new" \
  --output=json --output-path="$OUT/$NAME.report.json" --quiet
node -e '
const r = require(require("node:path").resolve(process.argv[1]));
const c = r.categories, a = r.audits;
console.log(`${r.finalDisplayedUrl}`);
for (const k of ["performance", "accessibility", "best-practices", "seo"]) console.log(`  ${k}: ${Math.round(c[k].score * 100)}`);
for (const k of ["first-contentful-paint", "largest-contentful-paint", "total-blocking-time", "cumulative-layout-shift", "speed-index"]) console.log(`  ${k}: ${a[k].displayValue}`);
' "$OUT/$NAME.report.json" | tee "$OUT/$NAME.summary.txt"
